# ruff: noqa: E501
"""Pure Problem Reports rules on a SchoolData snapshot (ported from the original TypeScript rules).

Nothing here touches the database: the service loads a snapshot, calls these functions (in a
thread pool where they search) and writes the returned plan.
"""

import math
import re
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Literal, NamedTuple, cast

from app.engine.engine import block_window
from app.engine.rules import (
    can_teach,
    cmp_key,
    day_patterns,
    fmt_num,
    is_complete_teacher,
    overlaps,
    teacher_groups,
    teacher_loads,
    teaches_level,
    to_minutes,
    to_time,
    units_for,
)
from app.engine.types import (
    DAYS,
    BlockRow,
    Day,
    FacultyRow,
    ScheduleEntryRow,
    SchoolData,
    SessionType,
    SubjectRow,
)

SETUP_REASONS = frozenset({"No Curriculum", "Subject Not Offered"})
TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
Defaults = dict[str, Any]


class Rejected(Exception):  # noqa: N818 - a business rejection, mapped to ApiProblem
    def __init__(self, status: int, message: str, field: str | None = None, **extra: Any) -> None:
        super().__init__(message)
        self.status = status
        self.message = message
        self.field = field
        self.extra = extra


class Meeting(NamedTuple):
    day: Day
    start: int
    end: int


def _natural(text: str) -> list[str | int]:
    return [int(p) if i % 2 else p.lower() for i, p in enumerate(re.split(r"(\d+)", text))]


# ---------- the report ----------


def problems_view(db: SchoolData, term_id: str) -> dict[str, Any]:
    entries = [s for s in db["schedule_entries"] if s["term_id"] == term_id]
    by_id = {s["id"]: s for s in entries}
    subjects = {s["id"]: s for s in db["subjects"]}
    blocks = {b["id"]: b for b in db["blocks"]}
    rooms = {r["id"]: r for r in db["rooms"]}
    items: list[dict[str, Any]] = []
    for e in db["schedule_exceptions"]:
        if e["term_id"] != term_id or e["status"] != "Open":
            continue
        subject = subjects.get(e["subject_id"] or "")
        block = blocks.get(e["block_id"] or "")
        entry = by_id.get(e.get("entry_id") or "")
        session_type = e.get("session_type")
        vacated = entry is not None and entry["faculty_id"] is None
        room = rooms.get(entry["room_id"] or "") if entry else None
        fix = (
            "setup"
            if e["reason"] in SETUP_REASONS or not session_type
            else ("auto" if vacated else "manual")
        )
        items.append(
            {
                "id": e["id"],
                "reason": e["reason"],
                "detail": e.get("detail") or "",
                "created_at": e.get("created_at"),
                "subject_id": e["subject_id"],
                "subject_code": subject["code"] if subject else None,
                "subject_title": subject["title"] if subject else None,
                "session_type": session_type or None,
                "block_id": e["block_id"],
                "block_name": block["name"] if block else None,
                "entry_id": entry["id"] if entry else None,
                "slot": (
                    {
                        "day": entry["day"],
                        "start": entry["start_time"],
                        "end": entry["end_time"],
                        "room_name": room["name"] if room else None,
                    }
                    if entry
                    else None
                ),
                "fix": fix,
            }
        )
    items.sort(key=lambda i: (cmp_key(i["reason"]), _natural(i["block_name"] or "")))
    return {
        "has_schedule": bool(entries),
        "items": items,
        "unassigned_slots": sum(1 for s in entries if s["faculty_id"] is None),
    }


# ---------- target of a resolve ----------


@dataclass
class Target:
    kind: Literal["exception", "entry"]
    id: str
    rows: list[ScheduleEntryRow]
    block_ids: list[str]
    subject_id: str
    type: SessionType
    exception_ids: list[str] = field(default_factory=list)


def class_rows(db: SchoolData, entry: ScheduleEntryRow) -> list[ScheduleEntryRow]:
    """Rows of a whole class: every day of the block(s), subject and session type."""
    group = entry["merged_group_id"]
    return [
        s
        for s in db["schedule_entries"]
        if s["term_id"] == entry["term_id"]
        and s["subject_id"] == entry["subject_id"]
        and s["session_type"] == entry["session_type"]
        and (s["merged_group_id"] == group if group else s["block_id"] == entry["block_id"])
    ]


def find_target(db: SchoolData, term_id: str, kind: str, target_id: str) -> Target:
    entries = [s for s in db["schedule_entries"] if s["term_id"] == term_id]
    if kind == "entry":
        entry = next((s for s in entries if s["id"] == target_id), None)
        if entry is None:
            raise Rejected(404, "That slot no longer exists.")
        group = entry["merged_group_id"]
        rows = (
            [s for s in entries if s["merged_group_id"] == group and s["day"] == entry["day"]]
            if group
            else [entry]
        )
        row_ids = {r["id"] for r in rows}
        return Target(
            "entry",
            target_id,
            rows,
            [r["block_id"] for r in rows],
            entry["subject_id"],
            entry["session_type"],
            [
                e["id"]
                for e in db["schedule_exceptions"]
                if e["status"] == "Open" and e.get("entry_id") in row_ids
            ],
        )
    exception = next(
        (e for e in db["schedule_exceptions"] if e["id"] == target_id and e["term_id"] == term_id),
        None,
    )
    if exception is None or exception["status"] != "Open":
        raise Rejected(404, "That problem is no longer open.")
    entry_id = exception.get("entry_id")
    if entry_id and any(s["id"] == entry_id for s in entries):
        return find_target(db, term_id, "entry", entry_id)
    session_type = exception.get("session_type")
    subject_id, block_id = exception["subject_id"], exception["block_id"]
    if not subject_id or not block_id or not session_type or exception["reason"] in SETUP_REASONS:
        raise Rejected(404, "Fix this problem in the setup data, then re-generate.")
    same = [
        e["id"]
        for e in db["schedule_exceptions"]
        if e["term_id"] == term_id
        and e["status"] == "Open"
        and e["block_id"] == block_id
        and e["subject_id"] == subject_id
        and e.get("session_type") == session_type
    ]
    return Target("exception", target_id, [], [block_id], subject_id, session_type, same)


# ---------- warnings (4.4) ----------


class Checker:
    """Clash, capacity, priority, qualification and units warnings for a proposed placement.

    Built once per request: `ignore` are the rows the change replaces, so they never clash.
    """

    def __init__(self, db: SchoolData, term_id: str, ignore: set[str]) -> None:
        self.db = db
        self.term_id = term_id
        self.by_day: dict[Day, list[tuple[ScheduleEntryRow, int, int]]] = {d: [] for d in DAYS}
        kept = [
            s for s in db["schedule_entries"] if s["term_id"] == term_id and s["id"] not in ignore
        ]
        for s in kept:
            self.by_day[s["day"]].append(
                (s, to_minutes(s["start_time"]), to_minutes(s["end_time"]))
            )
        self.loads = teacher_loads(cast(SchoolData, {**db, "schedule_entries": kept}), term_id)
        self.rooms = {r["id"]: r for r in db["rooms"]}
        self.teachers = {f["id"]: f for f in db["faculties"]}
        self.blocks = {b["id"]: b for b in db["blocks"]}
        self.subjects = {s["id"]: s for s in db["subjects"]}
        self.courses = {c["id"]: c for c in db["courses"]}
        self.departments = _names(db, "departments")
        self.room_types = _names(db, "room_types")
        self.has_tesda = any(
            t["term_id"] == term_id and t["start_date"] and t["end_date"]
            for t in db["tesda_batches"]
        )

    def _busy(
        self, m: Meeting, test: Callable[[ScheduleEntryRow], bool]
    ) -> ScheduleEntryRow | None:
        for s, a, b in self.by_day[m.day]:
            if test(s) and overlaps(a, b, m.start, m.end):
                return s
        return None

    def check(
        self,
        meetings: list[Meeting],
        room_id: str,
        faculty_id: str,
        block_ids: list[str],
        subject_id: str,
        type_: SessionType,
    ) -> list[dict[str, str]]:
        warnings: list[dict[str, str]] = []
        room = self.rooms.get(room_id)
        teacher = self.teachers.get(faculty_id)
        blocks = [self.blocks[b] for b in block_ids if b in self.blocks]

        def name(block_id: str) -> str:
            return self.blocks[block_id]["name"] if block_id in self.blocks else "?"

        def code(sid: str) -> str:
            return self.subjects[sid]["code"] if sid in self.subjects else "?"

        for m in meetings:
            at = f"{m.day} {to_time(m.start)}–{to_time(m.end)}"
            t = self._busy(m, lambda s: s["faculty_id"] == faculty_id)
            if t and teacher:
                warnings.append(
                    {
                        "kind": "clash",
                        "message": f"{teacher['name']} already teaches {code(t['subject_id'])} ({name(t['block_id'])}) on {at}.",
                    }
                )
            r = self._busy(m, lambda s: s["room_id"] == room_id or s["standby_room_id"] == room_id)
            if r and room:
                text = (
                    f"{room['name']} is used by {code(r['subject_id'])} ({name(r['block_id'])}) on {at}."
                    if r["room_id"] == room_id
                    else f"{room['name']} is held as a standby room on {at}."
                )
                warnings.append({"kind": "clash", "message": text})
            for b in block_ids:
                c = self._busy(m, lambda s, b=b: s["block_id"] == b)
                if c:
                    warnings.append(
                        {
                            "kind": "clash",
                            "message": f"{name(b)} already has {code(c['subject_id'])} on {at}.",
                        }
                    )
            if room and self.has_tesda:
                rule = next(
                    (
                        pr
                        for pr in self.db["room_priority_rules"]
                        if pr["room_id"] == room["id"]
                        and pr["day"] == m.day
                        and overlaps(
                            to_minutes(pr["start_time"]), to_minutes(pr["end_time"]), m.start, m.end
                        )
                    ),
                    None,
                )
                depts = {
                    self.courses[b["course_id"]]["department_id"]
                    for b in blocks
                    if b["course_id"] in self.courses
                }
                if rule and rule["department_id"] not in depts:
                    dept = self.departments.get(rule["department_id"], "another department")
                    warnings.append(
                        {
                            "kind": "priority",
                            "message": f"{room['name']} is reserved for {dept} on {at} (room priority rule).",
                        }
                    )

        headcount = sum(b["headcount"] or 0 for b in blocks)
        if room and room["capacity"] < headcount:
            warnings.append(
                {
                    "kind": "capacity",
                    "message": f"{room['name']} holds {room['capacity']}, but the class has {headcount} students.",
                }
            )
        subject = self.subjects.get(subject_id)
        wanted = (
            (subject["lecture_room_type_id"] if type_ == "lecture" else subject["lab_room_type_id"])
            if subject
            else None
        )
        if room and wanted and room["room_type_id"] != wanted:
            want = self.room_types.get(wanted, "another type")
            warnings.append(
                {"kind": "capacity", "message": f"{room['name']} is not a {want} room."}
            )

        if teacher:
            programs = [
                self.courses[b["course_id"]]["program_id"]
                if b["course_id"] in self.courses
                else None
                for b in blocks
            ]
            if not is_complete_teacher(teacher):
                warnings.append(
                    {
                        "kind": "qualification",
                        "message": f"{teacher['name']} is inactive or has an incomplete profile.",
                    }
                )
            elif not can_teach(teacher, subject_id) or not all(
                teaches_level(teacher, p) for p in programs
            ):
                warnings.append(
                    {
                        "kind": "qualification",
                        "message": f"{teacher['name']} is not set up to teach {code(subject_id)} at this level.",
                    }
                )
            load = self.loads.get(teacher["id"], 0)
            units = units_for(subject, type_) if subject else 0
            max_units = _max_units(self.db, teacher)
            if load + units > max_units:
                warnings.append(
                    {
                        "kind": "units",
                        "message": f"{teacher['name']} would carry {fmt_num(load + units)} units, over the maximum of {fmt_num(max_units)}.",
                    }
                )
        return warnings


def _names(db: SchoolData, table: str) -> dict[str, str]:
    """id -> name of a snapshot table the engine types leave out (departments, room types)."""
    rows: list[dict[str, Any]] = cast(dict[str, Any], db).get(table, [])
    return {r["id"]: r["name"] for r in rows}


def _max_units(db: SchoolData, teacher: FacultyRow) -> float:
    return next(
        (
            e["max_units"]
            for e in db["employment_types"]
            if e["id"] == teacher["employment_type_id"]
        ),
        0,
    )


# ---------- options (4.2) ----------


def resolve_options(db: SchoolData, term_id: str, kind: str, target_id: str) -> dict[str, Any]:
    target = find_target(db, term_id, kind, target_id)
    subject = next((s for s in db["subjects"] if s["id"] == target.subject_id), None)
    block_by_id = {b["id"]: b for b in db["blocks"]}
    blocks = [block_by_id[b] for b in target.block_ids if b in block_by_id]
    if subject is None or not blocks:
        raise Rejected(404, "The subject or block of this problem no longer exists.")
    courses = {c["id"]: c for c in db["courses"]}
    programs = [
        courses[b["course_id"]]["program_id"] if b["course_id"] in courses else None for b in blocks
    ]
    headcount = sum(b["headcount"] or 0 for b in blocks)
    units = units_for(subject, target.type)
    departments = _names(db, "departments")
    room_types = _names(db, "room_types")

    loads = teacher_loads(db, term_id)

    def qualified_of(f: FacultyRow) -> bool:
        return (
            is_complete_teacher(f)
            and can_teach(f, subject["id"])
            and all(teaches_level(f, p) for p in programs)
        )

    ordered = [
        f
        for g in teacher_groups(db, subject, [f for f in db["faculties"] if qualified_of(f)])
        for f in g
    ]
    ordered_ids = {f["id"] for f in ordered}
    others = sorted(
        (f for f in db["faculties"] if f["is_active"] and f["id"] not in ordered_ids),
        key=lambda f: cmp_key(f["name"]),
    )
    teachers = [
        {
            "id": f["id"],
            "name": f["name"],
            "department_name": departments.get(f["department_id"] or ""),
            "qualified": qualified_of(f),
            "load": loads.get(f["id"], 0),
            "max_units": _max_units(db, f),
        }
        for f in [*ordered, *others]
    ]

    wanted = (
        subject["lecture_room_type_id"] if target.type == "lecture" else subject["lab_room_type_id"]
    )
    rooms = sorted(
        (
            {
                "id": r["id"],
                "name": r["name"],
                "capacity": r["capacity"],
                "type_name": room_types.get(r["room_type_id"], ""),
                "type_matches": not wanted or r["room_type_id"] == wanted,
            }
            for r in db["rooms"]
            if r["is_active"]
        ),
        key=lambda r: (not r["type_matches"], not r["capacity"] >= headcount, r["capacity"]),
    )

    if target.kind == "entry":
        r0 = target.rows[0]
        defaults: Defaults = {
            "days": [r0["day"]],
            "start": r0["start_time"],
            "end": r0["end_time"],
            "room_id": r0["room_id"] or (rooms[0]["id"] if rooms else ""),
            "faculty_id": r0["faculty_id"] or (teachers[0]["id"] if teachers else ""),
        }
    else:
        defaults = _suggest(db, term_id, target, subject, blocks, rooms, teachers, headcount, units)

    joinable: list[dict[str, str]] = []
    if target.kind == "exception":
        seen: set[str] = set()
        for s in db["schedule_entries"]:
            if (
                s["term_id"] != term_id
                or s["subject_id"] != subject["id"]
                or s["session_type"] != target.type
                or s["block_id"] in target.block_ids
            ):
                continue
            key = s["merged_group_id"] or s["block_id"]
            if key in seen:
                continue
            seen.add(key)
            rows = class_rows(db, s)
            names = " + ".join(
                dict.fromkeys(
                    block_by_id[r["block_id"]]["name"] if r["block_id"] in block_by_id else "?"
                    for r in rows
                )
            )
            days = "/".join(dict.fromkeys(r["day"] for r in rows))
            joinable.append(
                {
                    "entry_id": s["id"],
                    "label": f"{names} · {days} {s['start_time']}–{s['end_time']}",
                }
            )

    return {
        "kind": target.kind,
        "target_id": target.id,
        "label": f"{subject['code']} {'lab' if target.type == 'lab' else 'lecture'} · {' + '.join(b['name'] for b in blocks)}",
        "subject_code": subject["code"],
        "session_type": target.type,
        "headcount": headcount,
        "units": units,
        "multi_day": target.kind == "exception",
        "defaults": defaults,
        "teachers": teachers,
        "rooms": rooms,
        "joinable": joinable,
    }


def _suggest(
    db: SchoolData,
    term_id: str,
    target: Target,
    subject: SubjectRow,
    blocks: list[BlockRow],
    rooms: list[dict[str, Any]],
    teachers: list[dict[str, Any]],
    headcount: int,
    units: float,
) -> Defaults:
    """First time, room and teacher with no warnings; else the first time the block is free."""
    rule = next((u for u in db["unit_rules"] if u["unit_type"] == target.type), None)
    hours = units * (rule["hours_per_unit"] if rule else 1)
    override = subject["lecture_sessions"] if target.type == "lecture" else subject["lab_sessions"]
    sessions = max(
        1, min(len(DAYS), override if override is not None else (1 if hours <= 1 else 2))
    )
    length = math.ceil(hours * 60 / sessions / 30) * 30
    start_min, end_min = block_window(db, blocks[0])
    fitting = [r for r in rooms if r["type_matches"] and r["capacity"] >= headcount]
    qualified = [t for t in teachers if t["qualified"]]
    checker = Checker(db, term_id, set())

    def run(meetings: list[Meeting], room_id: str, faculty_id: str) -> list[dict[str, str]]:
        return checker.check(
            meetings, room_id, faculty_id, target.block_ids, subject["id"], target.type
        )

    block_free: Defaults | None = None
    for days in day_patterns(sessions):
        start = start_min
        while start + length <= end_min:
            meetings = [Meeting(d, start, start + length) for d in days]
            base: Defaults = {"days": days, "start": to_time(start), "end": to_time(start + length)}
            start += 30
            if run(meetings, "", ""):
                continue
            if block_free is None:

                def clashes(
                    room_id: str, faculty_id: str, meetings: list[Meeting] = meetings
                ) -> int:
                    return sum(w["kind"] == "clash" for w in run(meetings, room_id, faculty_id))

                room = (
                    next(
                        (r for r in rooms if r["type_matches"] and clashes(r["id"], "") == 0), None
                    )
                    or next((r for r in rooms if clashes(r["id"], "") == 0), None)
                    or (rooms[0] if rooms else None)
                )
                teacher = next((t for t in qualified if clashes("", t["id"]) == 0), None) or (
                    qualified[0] if qualified else None
                )
                block_free = {
                    **base,
                    "room_id": room["id"] if room else "",
                    "faculty_id": teacher["id"] if teacher else "",
                }
            for room in fitting:
                for teacher in qualified:
                    if not run(meetings, room["id"], teacher["id"]):
                        return {**base, "room_id": room["id"], "faculty_id": teacher["id"]}
    if block_free is not None:
        return block_free
    return {
        "days": day_patterns(sessions)[0],
        "start": to_time(start_min),
        "end": to_time(start_min + length),
        "room_id": (fitting[0]["id"] if fitting else (rooms[0]["id"] if rooms else "")),
        "faculty_id": qualified[0]["id"] if qualified else "",
    }


# ---------- assign (4.3 to 4.7) ----------


@dataclass
class AssignPlan:
    overridden: bool
    exception_ids: list[str]
    archive_ids: list[str] = field(default_factory=list)
    new_rows: list[ScheduleEntryRow] = field(default_factory=list)
    group_rows: list[str] = field(default_factory=list)
    group_id: str | None = None


def _override_warnings(warnings: list[dict[str, str]], confirm: bool) -> None:
    clashes = [w["message"] for w in warnings if w.get("kind") == "clash"]
    if clashes:
        raise Rejected(409, clashes[0])
    if warnings and not confirm:
        raise Rejected(
            409, "The change breaks a rule.", code="OVERRIDE_WARNINGS", warnings=warnings
        )


def plan_assign(
    db: SchoolData,
    term_id: str,
    body: dict[str, Any],
    new_id: Callable[[], str],
    now: str,
) -> AssignPlan:
    kind = "entry" if body.get("entry_id") else "exception"
    target = find_target(
        db, term_id, kind, str(body.get("entry_id") or body.get("exception_id") or "")
    )
    confirm = body.get("confirm_override") is True

    if body.get("mode") == "join":
        if target.kind != "exception":
            raise Rejected(400, "Only an unplaced class can join another class.")
        anchor = next(
            (
                s
                for s in db["schedule_entries"]
                if s["id"] == body.get("join_entry_id") and s["term_id"] == term_id
            ),
            None,
        )
        if (
            anchor is None
            or anchor["subject_id"] != target.subject_id
            or anchor["session_type"] != target.type
        ):
            raise Rejected(
                400, "Pick a class with the same subject and session type.", "join_entry_id"
            )
        rows = class_rows(db, anchor)
        group = anchor["merged_group_id"] or str(uuid.uuid7())
        template = [
            r
            for i, r in enumerate(rows)
            if next(j for j, x in enumerate(rows) if x["day"] == r["day"]) == i
        ]
        meetings = [
            Meeting(r["day"], to_minutes(r["start_time"]), to_minutes(r["end_time"]))
            for r in template
        ]
        all_blocks = list(dict.fromkeys([*(r["block_id"] for r in rows), *target.block_ids]))
        warnings = Checker(db, term_id, {r["id"] for r in rows}).check(
            meetings,
            anchor["room_id"] or "",
            anchor["faculty_id"] or "",
            all_blocks,
            target.subject_id,
            target.type,
        )
        _override_warnings(warnings, confirm)
        added = [
            cast(
                ScheduleEntryRow,
                {
                    **r,
                    "id": new_id(),
                    "block_id": target.block_ids[0],
                    "merged_group_id": group,
                    "is_manual_override": True,
                    "created_at": now,
                },
            )
            for r in template
        ]
        return AssignPlan(
            bool(warnings), target.exception_ids, [], added, [r["id"] for r in rows], group
        )

    start, end = str(body.get("start") or ""), str(body.get("end") or "")
    if not TIME.match(start):
        raise Rejected(400, "Enter a start time.", "start")
    if not TIME.match(end) or to_minutes(end) <= to_minutes(start):
        raise Rejected(400, "The end time must be after the start time.", "end")
    raw_days = body.get("days")
    days: list[Day] = []
    for d in raw_days if isinstance(raw_days, list) else []:
        if d in DAYS:
            days.append(cast(Day, d))
    if not days:
        raise Rejected(400, "Pick at least one day.", "days")
    if target.kind == "entry" and len(days) != 1:
        raise Rejected(400, "A meeting is on one day.", "days")
    room = next((r for r in db["rooms"] if r["id"] == body.get("room_id") and r["is_active"]), None)
    if room is None:
        raise Rejected(400, "Pick an active room.", "room_id")
    teacher = next((f for f in db["faculties"] if f["id"] == body.get("faculty_id")), None)
    if teacher is None:
        raise Rejected(400, "Pick a teacher.", "faculty_id")

    meetings = [Meeting(d, to_minutes(start), to_minutes(end)) for d in days]
    ignore = {r["id"] for r in target.rows}
    warnings = Checker(db, term_id, ignore).check(
        meetings, room["id"], teacher["id"], target.block_ids, target.subject_id, target.type
    )
    _override_warnings(warnings, confirm)

    plan = AssignPlan(bool(warnings), target.exception_ids)
    if target.kind == "entry":
        # A move: archive the old rows, insert the new locked rows (history is kept).
        plan.archive_ids = [r["id"] for r in target.rows]
        plan.new_rows = [
            cast(
                ScheduleEntryRow,
                {
                    **r,
                    "id": new_id(),
                    "day": days[0],
                    "start_time": start,
                    "end_time": end,
                    "room_id": room["id"],
                    "faculty_id": teacher["id"],
                    "is_borrowed": False,
                    "standby_room_id": None,
                    "is_manual_override": True,
                },
            )
            for r in target.rows
        ]
    else:
        plan.new_rows = [
            ScheduleEntryRow(
                id=new_id(),
                term_id=term_id,
                subject_id=target.subject_id,
                block_id=target.block_ids[0],
                room_id=room["id"],
                faculty_id=teacher["id"],
                session_type=target.type,
                day=day,
                start_time=start,
                end_time=end,
                merged_group_id=None,
                is_borrowed=False,
                standby_room_id=None,
                is_manual_override=True,
                batch_id=None,
                created_at=now,
            )
            for day in days
        ]
    return plan


# ---------- Auto-Fill (D4.1) ----------


@dataclass
class FillPlan:
    assignments: dict[str, str]  # entry id -> faculty id
    filled_classes: int
    vacated: int


def plan_auto_fill(db: SchoolData, term_id: str) -> FillPlan:
    entries = [s for s in db["schedule_entries"] if s["term_id"] == term_id]
    vacated = [s for s in entries if s["faculty_id"] is None]
    classes: dict[str, list[ScheduleEntryRow]] = {}
    for s in vacated:
        key = f"{s['merged_group_id'] or s['block_id']}|{s['subject_id']}|{s['session_type']}"
        classes.setdefault(key, []).append(s)

    subjects = {s["id"]: s for s in db["subjects"]}
    block_by_id = {b["id"]: b for b in db["blocks"]}
    courses = {c["id"]: c for c in db["courses"]}
    assigned: dict[str, str] = {}
    filled_classes = 0
    for rows in classes.values():
        subject = subjects.get(rows[0]["subject_id"])
        if subject is None:
            continue
        programs = [
            courses[block_by_id[r["block_id"]]["course_id"]]["program_id"]
            if r["block_id"] in block_by_id and block_by_id[r["block_id"]]["course_id"] in courses
            else None
            for r in rows
        ]
        eligible = [
            f
            for f in db["faculties"]
            if is_complete_teacher(f)
            and can_teach(f, subject["id"])
            and all(teaches_level(f, p) for p in programs)
        ]
        current = [{**s, "faculty_id": assigned.get(s["id"], s["faculty_id"])} for s in entries]
        loads = teacher_loads(cast(SchoolData, {**db, "schedule_entries": current}), term_id)
        units = units_for(subject, rows[0]["session_type"])
        row_ids = {r["id"] for r in rows}
        spans = [(r["day"], to_minutes(r["start_time"]), to_minutes(r["end_time"])) for r in rows]

        def free(
            faculty_id: str,
            current: list[Any] = current,
            row_ids: set[str] = row_ids,
            spans: list[Any] = spans,
        ) -> bool:
            return not any(
                s["faculty_id"] == faculty_id
                and s["id"] not in row_ids
                and any(
                    d == s["day"]
                    and overlaps(a, b, to_minutes(s["start_time"]), to_minutes(s["end_time"]))
                    for d, a, b in spans
                )
                for s in current
            )

        pick = next(
            (
                f
                for g in teacher_groups(db, subject, eligible)
                for f in g
                if loads.get(f["id"], 0) + units <= _max_units(db, f) and free(f["id"])
            ),
            None,
        )
        if pick is None:
            continue
        for r in rows:
            assigned[r["id"]] = pick["id"]
        filled_classes += 1
    return FillPlan(assigned, filled_classes, len(vacated))
