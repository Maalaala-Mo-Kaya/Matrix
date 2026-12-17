"""The schedule engine: the original TypeScript engine, ported function by function.

Pure and deterministic: it takes the school data and returns the new slots and
exceptions. Iteration order, tie-breaking and id generation match the TypeScript
version so both engines produce the same schedule from the same data.
"""

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import TypedDict

from app.engine.rules import (
    STEP,
    can_teach,
    class_key,
    cmp_key,
    curriculum_version_for,
    day_patterns,
    fmt_num,
    is_complete_teacher,
    is_tesda_course,
    overlaps,
    subject_offered,
    teacher_groups,
    teaches_level,
    to_minutes,
    to_time,
    units_for,
)
from app.engine.types import (
    DAYS,
    BlockRow,
    Day,
    ExceptionReason,
    FacultyRow,
    RoomRow,
    ScheduleEntryRow,
    ScheduleExceptionRow,
    SchoolData,
    SessionType,
    SubjectRow,
    TermRow,
)

DEFAULT_WINDOW: tuple[int, int] = (to_minutes("07:30"), to_minutes("17:30"))


class EngineResult(TypedDict):
    """Same keys as the TypeScript EngineResult, in snake_case."""

    entries: list[ScheduleEntryRow]
    exceptions: list[ScheduleExceptionRow]
    placed_items: int
    moved_slots: int


class Busy:
    """Busy intervals per "kind:id|day"."""

    def __init__(self) -> None:
        self._map: dict[str, list[tuple[int, int]]] = {}

    def add(self, key: str, day: Day, start: int, end: int) -> None:
        self._map.setdefault(f"{key}|{day}", []).append((start, end))

    def remove(self, key: str, day: Day, start: int, end: int) -> None:
        lst = self._map.get(f"{key}|{day}", [])
        for i, (s, e) in enumerate(lst):
            if s == start and e == end:
                del lst[i]
                return

    def free(self, key: str, day: Day, start: int, end: int) -> bool:
        return not any(overlaps(s, e, start, end) for s, e in self._map.get(f"{key}|{day}", []))

    def minutes(self, key: str, day: Day) -> int:
        """Minutes already booked on a day."""
        return sum(e - s for s, e in self._map.get(f"{key}|{day}", []))

    def adjacent(self, key: str, day: Day, start: int, end: int) -> bool:
        """A class that ends when this one starts, or starts when it ends (no idle gap)."""
        return any(e == start or s == end for s, e in self._map.get(f"{key}|{day}", []))


@dataclass
class WorkItem:
    key: str
    blocks: list[BlockRow]
    subject: SubjectRow
    type: SessionType
    sessions: int
    length: int
    """Minutes per session."""
    units: float
    headcount: int
    is_tesda: bool
    batch_id: str | None
    department_id: str | None
    program_id: str | None
    window: tuple[int, int]
    eligible: list[FacultyRow]


@dataclass
class Context:
    db: SchoolData
    term: TermRow
    new_id: Callable[[], str]
    now: str
    rows: list[ScheduleEntryRow]
    """Working copy of the term's slots: the starting slots (cloned, may be moved) plus new ones."""


@dataclass
class Placed:
    entries: list[ScheduleEntryRow]
    moved: int


@dataclass
class Failed:
    reason: ExceptionReason
    detail: str


type ReservedFor = Callable[[str, Day, int, int], str | None]


def block_window(db: SchoolData, block: BlockRow) -> tuple[int, int]:
    if block["custom_start"] and block["custom_end"]:
        return (to_minutes(block["custom_start"]), to_minutes(block["custom_end"]))
    shift = next((s for s in db["time_shifts"] if s["id"] == block["time_shift_id"]), None)
    return (
        (to_minutes(shift["start_time"]), to_minutes(shift["end_time"]))
        if shift
        else DEFAULT_WINDOW
    )


def _group_of(s: ScheduleEntryRow) -> str:
    return s["merged_group_id"] if s["merged_group_id"] is not None else s["block_id"]


def build_work_items(
    db: SchoolData,
    term: TermRow,
    existing: list[ScheduleEntryRow],
    only_block_ids: frozenset[str] | set[str] | None = None,
    on_exception: Callable[
        [ExceptionReason, BlockRow, SubjectRow | None, SessionType | None, str], None
    ]
    | None = None,
) -> list[WorkItem]:
    """The classes still to place (flowchart 19, 3.6 to 3.7), before any ordering or merging.

    `existing` are the slots the term already has: a class they cover is left out. A block or
    subject that cannot be placed at all is reported through `on_exception`.
    """

    def log(
        reason: ExceptionReason,
        block: BlockRow,
        subject: SubjectRow | None,
        type_: SessionType | None,
        detail: str,
    ) -> None:
        if on_exception is not None:
            on_exception(reason, block, subject, type_, detail)

    def hours_per_unit(type_: SessionType) -> float:
        rule = next((r for r in db["unit_rules"] if r["unit_type"] == type_), None)
        return rule["hours_per_unit"] if rule else (1 if type_ == "lecture" else 3)

    teachers = [f for f in db["faculties"] if is_complete_teacher(f)]
    batches_with_dates = [
        b
        for b in db["tesda_batches"]
        if b["term_id"] == term["id"] and b["start_date"] and b["end_date"]
    ]
    items: list[WorkItem] = []
    active_course_ids = {c["id"] for c in db["courses"] if c["is_active"]}
    blocks = sorted(
        (
            b
            for b in db["blocks"]
            if b["is_active"]
            and b["semester_type_id"] == term["semester_type_id"]
            and (b["headcount"] or 0) > 0
            and b["course_id"] in active_course_ids
            and (only_block_ids is None or b["id"] in only_block_ids)
        ),
        key=lambda b: cmp_key(b["name"]),
    )

    for block in blocks:
        course = next((c for c in db["courses"] if c["id"] == block["course_id"]), None)
        version = curriculum_version_for(db, block, term)
        curriculum_rows = (
            [
                r
                for r in db["curriculum"]
                if r["version_id"] == version["id"]
                and r["year_level"] == block["year_level"]
                and r["semester_type_id"] == term["semester_type_id"]
            ]
            if version
            else []
        )
        if not curriculum_rows:
            log(
                "No Curriculum",
                block,
                None,
                None,
                f"{block['name']} has no curriculum rows for this year level and semester.",
            )
            continue
        is_tesda = is_tesda_course(db, block["course_id"])
        batch = (
            next(
                (
                    b
                    for b in batches_with_dates
                    if b["course_id"] == block["course_id"]
                    and b["year_level"] == block["year_level"]
                ),
                None,
            )
            if is_tesda
            else None
        )
        # A TESDA block with a missing or pending batch is left out silently (placed later).
        if is_tesda and batch is None:
            continue

        for row in curriculum_rows:
            subject = next((s for s in db["subjects"] if s["id"] == row["subject_id"]), None)
            if subject is None:
                continue
            if not subject_offered(subject, term):
                log(
                    "Subject Not Offered",
                    block,
                    subject,
                    None,
                    f"{subject['code']} is inactive or not taught in this semester.",
                )
                continue
            for type_ in ("lecture", "lab"):
                units = units_for(subject, type_)
                if units <= 0:
                    continue
                if any(
                    s["block_id"] == block["id"]
                    and s["subject_id"] == subject["id"]
                    and s["session_type"] == type_
                    for s in existing
                ):
                    continue
                hours = units * hours_per_unit(type_)
                override = (
                    subject["lecture_sessions"] if type_ == "lecture" else subject["lab_sessions"]
                )
                default_sessions = 1 if hours <= 1 else 2
                sessions = max(
                    1, min(len(DAYS), override if override is not None else default_sessions)
                )
                length = math.ceil((hours * 60) / sessions / STEP) * STEP
                program_id = course["program_id"] if course else None
                items.append(
                    WorkItem(
                        key=f"{block['id']}|{subject['id']}|{type_}",
                        blocks=[block],
                        subject=subject,
                        type=type_,
                        sessions=sessions,
                        length=length,
                        units=units,
                        headcount=block["headcount"] or 0,
                        is_tesda=is_tesda,
                        batch_id=batch["id"] if batch else None,
                        department_id=course["department_id"] if course else None,
                        program_id=program_id,
                        window=block_window(db, block),
                        eligible=[
                            f
                            for f in teachers
                            if can_teach(f, subject["id"]) and teaches_level(f, program_id)
                        ],
                    )
                )
    return items


def sort_work_items(db: SchoolData, items: list[WorkItem]) -> None:
    """The order the engine places classes in (flowchart 19, note 6), in place.

    TESDA classes with dates first, then most-constrained-first: the fewest rooms or teachers
    that can take the class, then the longer sessions. A stable sort keeps the earlier order
    (fewest eligible teachers, largest headcount) as the tie-break.
    """
    items.sort(key=lambda i: (-int(i.is_tesda), len(i.eligible), -i.headcount, cmp_key(i.key)))

    def fitting_rooms(item: WorkItem) -> int:
        room_type = (
            item.subject["lecture_room_type_id"]
            if item.type == "lecture"
            else item.subject["lab_room_type_id"]
        )
        return sum(
            1
            for r in db["rooms"]
            if r["is_active"]
            and (not room_type or r["room_type_id"] == room_type)
            and r["capacity"] >= item.headcount
        )

    items.sort(
        key=lambda item: (
            -int(item.is_tesda),
            min(fitting_rooms(item), len(item.eligible)),
            fitting_rooms(item),
            len(item.eligible),
            -item.length,
        )
    )


def run_engine(
    db: SchoolData,
    term: TermRow,
    new_id: Callable[[], str],
    now: str,
    *,
    only_block_ids: frozenset[str] | set[str] | None = None,
) -> EngineResult:
    """Place classes for a term around the slots it already has.

    Generate passes the data with the automated slots and the clearable exceptions
    removed, so only locked slots remain; TESDA Placement passes the whole term and
    one batch's blocks.
    """
    existing = [s for s in db["schedule_entries"] if s["term_id"] == term["id"]]
    ctx = Context(db=db, term=term, new_id=new_id, now=now, rows=[s.copy() for s in existing])
    exceptions: list[ScheduleExceptionRow] = []

    def log_exception(
        reason: ExceptionReason,
        block: BlockRow,
        subject: SubjectRow | None,
        type_: SessionType | None,
        detail: str,
    ) -> None:
        exceptions.append(
            {
                "id": f"ex-{new_id()}",
                "term_id": term["id"],
                "status": "Open",
                "reason": reason,
                "subject_id": subject["id"] if subject else None,
                "block_id": block["id"],
                "session_type": type_,
                "detail": detail,
                "created_at": now,
            }
        )

    # Occupancy and teaching loads start from the slots the term already has (flowchart 19, 3.6).
    busy = Busy()
    load: dict[str, float] = {}
    counted: set[str] = set()
    for s in existing:
        start, end = to_minutes(s["start_time"]), to_minutes(s["end_time"])
        if s["room_id"]:
            busy.add(f"room:{s['room_id']}", s["day"], start, end)
        if s["standby_room_id"]:
            busy.add(f"room:{s['standby_room_id']}", s["day"], start, end)
        if s["block_id"]:
            busy.add(f"block:{s['block_id']}", s["day"], start, end)
        faculty_id = s["faculty_id"]
        if faculty_id:
            busy.add(f"fac:{faculty_id}", s["day"], start, end)
            key = class_key(faculty_id, s["subject_id"], s["session_type"], _group_of(s))
            subject = next((x for x in db["subjects"] if x["id"] == s["subject_id"]), None)
            if key not in counted and subject is not None:
                counted.add(key)
                load[faculty_id] = load.get(faculty_id, 0) + units_for(subject, s["session_type"])

    # ----- work list (flowchart 19, 3.6 to 3.7) -----
    items = build_work_items(db, term, existing, only_block_ids, log_exception)
    priority_active = any(
        b["term_id"] == term["id"] and b["start_date"] and b["end_date"]
        for b in db["tesda_batches"]
    )

    sort_work_items(db, items)

    def reserved_for(room_id: str, day: Day, start: int, end: int) -> str | None:
        if not priority_active:
            return None
        for r in db["room_priority_rules"]:
            if (
                r["room_id"] == room_id
                and r["day"] == day
                and overlaps(to_minutes(r["start_time"]), to_minutes(r["end_time"]), start, end)
            ):
                return r["department_id"]
        return None

    placed_items = 0
    moved_slots = 0
    queue = list(items)

    while queue:
        item = queue.pop(0)

        # Cross-course merge (flowchart 19): same subject, session type, year level and semester.
        if item.blocks[0]["merge_eligible"]:
            i = 0
            while i < len(queue):
                other = queue[i]
                ob = other.blocks[0]
                same_shape = (
                    other.subject["id"] == item.subject["id"]
                    and other.type == item.type
                    and ob["merge_eligible"]
                    and ob["year_level"] == item.blocks[0]["year_level"]
                    and ob["semester_type_id"] == item.blocks[0]["semester_type_id"]
                    and not any(b["course_id"] == ob["course_id"] for b in item.blocks)
                )
                window = (
                    max(item.window[0], other.window[0]),
                    min(item.window[1], other.window[1]),
                )
                if not same_shape or window[1] - window[0] < item.length:
                    i += 1
                    continue
                item.blocks.append(ob)
                item.headcount += other.headcount
                item.window = window
                other_ids = {f["id"] for f in other.eligible}
                item.eligible = [f for f in item.eligible if f["id"] in other_ids]
                del queue[i]

        outcome = place_item(ctx, item, busy, load, reserved_for)
        if isinstance(outcome, Placed):
            ctx.rows.extend(outcome.entries)
            placed_items += 1
            moved_slots += outcome.moved
        else:
            for block in item.blocks:
                log_exception(outcome.reason, block, item.subject, item.type, outcome.detail)

    return {
        "entries": ctx.rows,
        "exceptions": exceptions,
        "placed_items": placed_items,
        "moved_slots": moved_slots,
    }


@dataclass
class _Time:
    days: list[Day]
    start: int
    end: int
    score: int
    spread: int
    order: int


MAX_NAMED_TEACHERS = 6


def _max_units(db: SchoolData, f: FacultyRow) -> float:
    emp = next((e for e in db["employment_types"] if e["id"] == f["employment_type_id"]), None)
    return emp["max_units"] if emp else 0


def teacher_roster(
    db: SchoolData, teachers: list[FacultyRow], load: dict[str, float], *, with_units: bool = True
) -> str:
    """Names the teachers a problem report is about (first few, then a count of the rest).

    With units: "Aileen Jumao-as 24/24 units" (given / maximum).
    """
    parts = [
        f"{f['name']} {fmt_num(load.get(f['id'], 0))}/{fmt_num(_max_units(db, f))} units"
        if with_units
        else f["name"]
        for f in sorted(teachers, key=lambda f: cmp_key(f["name"]))
    ]
    more = len(parts) - MAX_NAMED_TEACHERS
    shown = ", ".join(parts[:MAX_NAMED_TEACHERS])
    return f"{shown} and {more} more" if more > 0 else shown


def place_item(
    ctx: Context,
    item: WorkItem,
    busy: Busy,
    load: dict[str, float],
    reserved_for: ReservedFor,
) -> Placed | Failed:
    db = ctx.db
    label = f"{item.subject['code']} {item.type} for {' + '.join(b['name'] for b in item.blocks)}"
    room_type = (
        item.subject["lecture_room_type_id"]
        if item.type == "lecture"
        else item.subject["lab_room_type_id"]
    )

    def fits(r: RoomRow) -> bool:
        return (
            r["is_active"]
            and (not room_type or r["room_type_id"] == room_type)
            and r["capacity"] >= item.headcount
        )

    rooms = sorted(
        (r for r in db["rooms"] if fits(r)), key=lambda r: (r["capacity"], cmp_key(r["name"]))
    )

    if not item.eligible:
        return Failed(
            "No Qualified Teacher Available",
            f"No active, complete teacher can teach {label}.",
        )
    if not rooms:
        return Failed(
            "No Room Available",
            f"No active room of the right type holds {item.headcount} students ({label}).",
        )

    # Checked before the time search (flowchart 20, D3.5a), so a full teaching load is never
    # reported as a schedule clash.
    with_room = [f for f in item.eligible if load.get(f["id"], 0) + item.units <= _max_units(db, f)]
    if not with_room:
        return Failed(
            "No Qualified Teacher Available",
            f"No qualified teacher has {fmt_num(item.units)} units to spare ({label}). "
            f"Qualified: {teacher_roster(db, item.eligible, load)}.",
        )

    # Teacher order (flowchart 20, note 1), before the per-time preferences.
    groups = teacher_groups(db, item.subject, item.eligible)
    first_choice = groups[0][:3]

    def in_windows(f: FacultyRow, days: list[Day], start: int, end: int) -> bool:
        return not f["time_windows"] or all(
            any(
                w["day"] == d and to_minutes(w["start"]) <= start and end <= to_minutes(w["end"])
                for w in f["time_windows"]
            )
            for d in days
        )

    def next_to(f: FacultyRow, days: list[Day], start: int, end: int) -> bool:
        return any(busy.adjacent(f"fac:{f['id']}", d, start, end) for d in days)

    # Candidate times, ordered by the first-choice teachers' windows, then adjacency,
    # then the days the block has the least class time on (spreads the week).
    times: list[_Time] = []
    for p, days in enumerate(day_patterns(item.sessions)):
        start = item.window[0]
        while start + item.length <= item.window[1]:
            end = start + item.length
            score = (
                2
                if any(f["time_windows"] and in_windows(f, days, start, end) for f in first_choice)
                else 0
            ) + (1 if any(next_to(f, days, start, end) for f in first_choice) else 0)
            spread = sum(busy.minutes(f"block:{b['id']}", d) for d in days for b in item.blocks)
            times.append(_Time(days, start, end, score, spread, p * 1000 + start))
            start += STEP
    times.sort(key=lambda t: (-t.score, t.spread, t.order))

    block_has_free_time = False
    room_found = False
    teacher_clash = False
    for t in times:
        days, start, end = t.days, t.start, t.end
        if not all(busy.free(f"block:{b['id']}", d, start, end) for b in item.blocks for d in days):
            continue
        block_has_free_time = True

        # Rooms free at this time, with borrowing rules (flowchart 19, D3.4).
        def free(r: RoomRow, days: list[Day] = days, start: int = start, end: int = end) -> bool:
            return all(busy.free(f"room:{r['id']}", d, start, end) for d in days)

        # TESDA Placement (flowchart 21): a room held only by borrowed regular classes can be
        # freed by moving them to their standby room. A class that is not borrowed never moves.
        def movable(
            r: RoomRow, days: list[Day] = days, start: int = start, end: int = end
        ) -> list[ScheduleEntryRow] | None:
            if not item.is_tesda:
                return None
            at = [
                s
                for s in ctx.rows
                if s["day"] in days
                and overlaps(to_minutes(s["start_time"]), to_minutes(s["end_time"]), start, end)
                and (s["room_id"] == r["id"] or s["standby_room_id"] == r["id"])
            ]
            if not at or any(
                s["room_id"] != r["id"] or not s["is_borrowed"] or not s["standby_room_id"]
                for s in at
            ):
                return None
            return at

        to_move: dict[str, list[ScheduleEntryRow]] = {}
        for r in rooms:
            if free(r):
                continue
            moving_rows = movable(r)
            if moving_rows is not None:
                to_move[r["id"]] = moving_rows

        def borrowed_from(
            r: RoomRow, days: list[Day] = days, start: int = start, end: int = end
        ) -> bool:
            for d in days:
                dept = reserved_for(r["id"], d, start, end)
                if dept is not None and dept != item.department_id:
                    return True
            return False

        def own_priority(
            r: RoomRow, days: list[Day] = days, start: int = start, end: int = end
        ) -> bool:
            return item.is_tesda and any(
                reserved_for(r["id"], d, start, end) == item.department_id for d in days
            )

        def room_adjacent(
            r: RoomRow, days: list[Day] = days, start: int = start, end: int = end
        ) -> bool:
            return any(busy.adjacent(f"room:{r['id']}", d, start, end) for d in days)

        candidates = sorted(
            (r for r in rooms if free(r) or r["id"] in to_move),
            key=lambda r: (
                -int(own_priority(r)),
                int(r["id"] in to_move),
                int(borrowed_from(r)),
                -int(room_adjacent(r)),
            ),
        )
        room: RoomRow | None = None
        standby: RoomRow | None = None
        for r in candidates:
            if not borrowed_from(r):
                room = r
                break
            spare = next(
                (
                    s
                    for s in sorted(
                        db["rooms"],
                        key=lambda s: (
                            s["room_type_id"] != room_type,
                            s["capacity"],
                            cmp_key(s["name"]),
                        ),
                    )
                    if s["is_active"]
                    and s["capacity"] >= item.headcount
                    and s["id"] != r["id"]
                    and free(s)
                    and not borrowed_from(s)
                    and not any(reserved_for(s["id"], d, start, end) is not None for d in days)
                ),
                None,
            )
            if spare is not None:
                room = r
                standby = spare
                break
        if room is None:
            continue
        room_found = True

        # Teacher match (flowchart 20): groups in order, preferred windows and adjacency first.
        ordered = [
            f
            for g in groups
            for f in sorted(
                g,
                key=lambda f: (
                    -int(in_windows(f, days, start, end)),
                    -int(next_to(f, days, start, end)),
                ),
            )
        ]
        teacher: FacultyRow | None = None
        for f in ordered:
            emp = next(
                (e for e in db["employment_types"] if e["id"] == f["employment_type_id"]), None
            )
            max_units = emp["max_units"] if emp else 0
            if load.get(f["id"], 0) + item.units > max_units:
                continue
            if not all(busy.free(f"fac:{f['id']}", d, start, end) for d in days):
                teacher_clash = True
                continue
            teacher = f
            break
        if teacher is None:
            continue

        # Move the borrowed classes that held the room to their standby room (flowchart 21).
        moving = to_move.get(room["id"], [])
        for row in moving:
            busy.remove(
                f"room:{room['id']}",
                row["day"],
                to_minutes(row["start_time"]),
                to_minutes(row["end_time"]),
            )
            row["room_id"] = row["standby_room_id"]
            row["is_borrowed"] = False
            row["standby_room_id"] = None

        # Save (flowchart 20, 3.12): one row per block and day.
        group = f"mg-{ctx.new_id()}" if len(item.blocks) > 1 else None
        entries: list[ScheduleEntryRow] = []
        for d in days:
            busy.add(f"room:{room['id']}", d, start, end)
            if standby is not None:
                busy.add(f"room:{standby['id']}", d, start, end)
            busy.add(f"fac:{teacher['id']}", d, start, end)
            for b in item.blocks:
                busy.add(f"block:{b['id']}", d, start, end)
                entries.append(
                    {
                        "id": f"se-{ctx.new_id()}",
                        "term_id": ctx.term["id"],
                        "subject_id": item.subject["id"],
                        "block_id": b["id"],
                        "room_id": room["id"],
                        "faculty_id": teacher["id"],
                        "session_type": item.type,
                        "day": d,
                        "start_time": to_time(start),
                        "end_time": to_time(end),
                        "merged_group_id": group,
                        "is_borrowed": standby is not None,
                        "standby_room_id": standby["id"] if standby else None,
                        "is_manual_override": False,
                        "batch_id": item.batch_id,
                        "created_at": ctx.now,
                    }
                )
        load[teacher["id"]] = load.get(teacher["id"], 0) + item.units
        return Placed(entries, len(moving))

    # 1-hop relocation fallback: if a single non-locked class blocks a valid slot,
    # move that blocker to another free slot so both classes fit without clashes.
    relocated = _try_relocate_blocker(
        ctx, item, times, rooms, groups, busy, load, reserved_for, in_windows, next_to
    )
    if relocated is not None:
        return relocated

    # The reason says what actually blocked the item (flowchart 20, note 5).
    if not block_has_free_time:
        return Failed(
            "Schedule Clash",
            f"The block has no free {item.length} minutes on {item.sessions} "
            f"{'day' if item.sessions == 1 else 'days'} inside its hours "
            f"({to_time(item.window[0])} to {to_time(item.window[1])}); its week is full "
            f"({label}). Widen the block's hours or lower its classes.",
        )
    if not room_found:
        return Failed(
            "No Room Available",
            f"No free room of the right type when the block is free ({label}).",
        )
    if teacher_clash:
        return Failed(
            "Schedule Clash",
            "At every time with a free block and room, the qualified teachers with units to "
            f"spare were busy ({label}). Teachers: "
            f"{teacher_roster(db, with_room, load, with_units=False)}.",
        )
    return Failed(
        "No Qualified Teacher Available",
        f"No qualified teacher could take it ({label}). "
        f"Qualified: {teacher_roster(db, item.eligible, load)}.",
    )


def _try_relocate_blocker(
    ctx: Context,
    item: WorkItem,
    times: list[_Time],
    rooms: list[RoomRow],
    groups: list[list[FacultyRow]],
    busy: Busy,
    load: dict[str, float],
    reserved_for: ReservedFor,
    in_windows: Callable[[FacultyRow, list[Day], int, int], bool],
    next_to: Callable[[FacultyRow, list[Day], int, int], bool],
) -> Placed | None:
    """Try moving one non-locked blocking class to another free slot so `item` can fit."""
    db = ctx.db
    room_ids = {r["id"] for r in rooms}
    block_ids = {b["id"] for b in item.blocks}
    eligible_teachers = [
        f
        for g in groups
        for f in g
        if (
            (
                emp := next(
                    (e for e in db["employment_types"] if e["id"] == f["employment_type_id"]),
                    None,
                )
            )
            is not None
            and load.get(f["id"], 0) + item.units <= emp["max_units"]
        )
    ]
    teacher_ids = {f["id"] for f in eligible_teachers}
    if not teacher_ids or not room_ids:
        return None

    # Group movable single-class rows by (block_id, subject_id, session_type).
    movable_groups: dict[tuple[str, str, SessionType], list[ScheduleEntryRow]] = {}
    for row in ctx.rows:
        if (
            row["is_manual_override"]
            or row["merged_group_id"] is not None
            or row["is_borrowed"]
            or row["batch_id"] is not None
            or row["room_id"] is None
            or row["faculty_id"] is None
        ):
            continue
        key = (row["block_id"], row["subject_id"], row["session_type"])
        movable_groups.setdefault(key, []).append(row)

    def _toggle_busy(rows: list[ScheduleEntryRow], add: bool) -> None:
        fn = busy.add if add else busy.remove
        for r in rows:
            s0 = to_minutes(r["start_time"])
            e0 = to_minutes(r["end_time"])
            fn(f"block:{r['block_id']}", r["day"], s0, e0)
            if r["room_id"]:
                fn(f"room:{r['room_id']}", r["day"], s0, e0)
            if r["faculty_id"]:
                fn(f"fac:{r['faculty_id']}", r["day"], s0, e0)

    def _find_blocker_dest(
        b_rows: list[ScheduleEntryRow],
    ) -> tuple[list[Day], int, int, str] | None:
        sample = b_rows[0]
        b_block = next((b for b in db["blocks"] if b["id"] == sample["block_id"]), None)
        b_subj = next((s for s in db["subjects"] if s["id"] == sample["subject_id"]), None)
        if b_block is None or b_subj is None:
            return None
        b_len = to_minutes(sample["end_time"]) - to_minutes(sample["start_time"])
        b_win = block_window(db, b_block)
        b_hc = b_block["headcount"] or 0
        b_rtype = (
            b_subj["lecture_room_type_id"]
            if sample["session_type"] == "lecture"
            else b_subj["lab_room_type_id"]
        )
        b_rooms = sorted(
            (
                r
                for r in db["rooms"]
                if r["is_active"]
                and (not b_rtype or r["room_type_id"] == b_rtype)
                and r["capacity"] >= b_hc
            ),
            key=lambda r: (r["capacity"], cmp_key(r["name"])),
        )
        fac_id = sample["faculty_id"]
        if not fac_id:
            return None
        for b_days in day_patterns(len(b_rows)):
            if len(b_days) != len(b_rows):
                continue
            b_start = b_win[0]
            while b_start + b_len <= b_win[1]:
                b_end = b_start + b_len
                if all(
                    busy.free(f"block:{b_block['id']}", d, b_start, b_end) for d in b_days
                ) and all(busy.free(f"fac:{fac_id}", d, b_start, b_end) for d in b_days):
                    for r in b_rooms:
                        room_ok = all(
                            busy.free(f"room:{r['id']}", d, b_start, b_end) for d in b_days
                        ) and not any(
                            reserved_for(r["id"], d, b_start, b_end) is not None for d in b_days
                        )
                        if room_ok:
                            return (b_days, b_start, b_end, r["id"])
                b_start += STEP
        return None

    for t in times:
        days, start, end = t.days, t.start, t.end
        # Find blockers overlapping (days, start, end) on item's blocks, rooms, or teachers.
        hit_keys: list[tuple[str, str, SessionType]] = []
        seen_keys: set[tuple[str, str, SessionType]] = set()
        for bkey, brows in movable_groups.items():
            for r in brows:
                if r["day"] not in days:
                    continue
                if not overlaps(to_minutes(r["start_time"]), to_minutes(r["end_time"]), start, end):
                    continue
                if (
                    r["block_id"] in block_ids
                    or r["room_id"] in room_ids
                    or r["faculty_id"] in teacher_ids
                ):
                    if bkey not in seen_keys:
                        seen_keys.add(bkey)
                        hit_keys.append(bkey)
                    break

        for bkey in hit_keys:
            brows = movable_groups[bkey]
            _toggle_busy(brows, add=False)
            # Check if item itself can now fit at `t`.
            item_block_free = all(
                busy.free(f"block:{b['id']}", d, start, end) for b in item.blocks for d in days
            )
            free_room = next(
                (
                    r
                    for r in rooms
                    if all(busy.free(f"room:{r['id']}", d, start, end) for d in days)
                    and not any(reserved_for(r["id"], d, start, end) is not None for d in days)
                ),
                None,
            )
            free_teacher = next(
                (
                    f
                    for f in sorted(
                        eligible_teachers,
                        key=lambda f: (
                            -int(in_windows(f, days, start, end)),
                            -int(next_to(f, days, start, end)),
                        ),
                    )
                    if all(busy.free(f"fac:{f['id']}", d, start, end) for d in days)
                ),
                None,
            )
            if not (item_block_free and free_room is not None and free_teacher is not None):
                _toggle_busy(brows, add=True)
                continue

            # Reserve item's slot temporarily, then look for a new home for the blocker.
            for d in days:
                busy.add(f"room:{free_room['id']}", d, start, end)
                busy.add(f"fac:{free_teacher['id']}", d, start, end)
                for b in item.blocks:
                    busy.add(f"block:{b['id']}", d, start, end)

            dest = _find_blocker_dest(brows)
            if dest is None:
                # Undo item's temp reservation and restore blocker.
                for d in days:
                    busy.remove(f"room:{free_room['id']}", d, start, end)
                    busy.remove(f"fac:{free_teacher['id']}", d, start, end)
                    for b in item.blocks:
                        busy.remove(f"block:{b['id']}", d, start, end)
                _toggle_busy(brows, add=True)
                continue

            # Commit blocker's new slot + return Placed for item.
            b_days, b_start, b_end, b_room_id = dest
            for idx, r in enumerate(brows):
                r["day"] = b_days[idx]
                r["start_time"] = to_time(b_start)
                r["end_time"] = to_time(b_end)
                r["room_id"] = b_room_id
            _toggle_busy(brows, add=True)

            group = f"mg-{ctx.new_id()}" if len(item.blocks) > 1 else None
            entries: list[ScheduleEntryRow] = []
            for d in days:
                for b in item.blocks:
                    entries.append(
                        {
                            "id": f"se-{ctx.new_id()}",
                            "term_id": ctx.term["id"],
                            "subject_id": item.subject["id"],
                            "block_id": b["id"],
                            "room_id": free_room["id"],
                            "faculty_id": free_teacher["id"],
                            "session_type": item.type,
                            "day": d,
                            "start_time": to_time(start),
                            "end_time": to_time(end),
                            "merged_group_id": group,
                            "is_borrowed": False,
                            "standby_room_id": None,
                            "is_manual_override": False,
                            "batch_id": item.batch_id,
                            "created_at": ctx.now,
                        }
                    )
            load[free_teacher["id"]] = load.get(free_teacher["id"], 0) + item.units
            return Placed(entries, len(brows))

    return None
