"""Faculties, rooms, room priority rules, teacher priority and curriculum (B2b).

Messages, field keys and rules follow the original configuration rules exactly.
"""

import uuid
from datetime import time
from typing import Any

from sqlalchemy import Select, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.models.academic import Course, Curriculum, CurriculumVersion, Subject
from app.models.faculty import (
    Faculty,
    FacultyLevel,
    FacultySubject,
    FacultyTimeWindow,
    Room,
    RoomPriorityRule,
    SubjectTeacherPriority,
)
from app.models.reference import (
    AcademicTerm,
    Building,
    Department,
    EmploymentType,
    Program,
    RoomType,
)
from app.models.schedule import ScheduleEntry
from app.services.config.base import (
    NOT_FOUND,
    Body,
    ResourceDef,
    Values,
    boolean,
    end_after_start,
    fmt_time,
    hhmm,
    id_list,
    integer,
    invalid,
    is_taken,
    live_count,
    ref,
    ref_optional,
    sync_links,
    text,
)

Usage = list[tuple[str, Select[Any]]]

DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")


def _keep(model: Any, existing_value: uuid.UUID | None) -> Any:
    """Active rows, plus the one the record already points at."""
    return or_(model.is_active.is_(True), model.id == existing_value)


def _live_term_ids() -> Select[Any]:
    return select(AcademicTerm.id).where(
        AcademicTerm.archived_at.is_(None), AcademicTerm.is_archived.is_(False)
    )


# ---------- faculties ----------


def _parse_windows(body: Body) -> list[tuple[str, time, time]]:
    raw = body.get("time_windows")
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise invalid("time_windows", "Preferred time windows are malformed.")
    windows: list[tuple[str, time, time]] = []
    for i, item in enumerate(raw, start=1):
        row: Body = item if isinstance(item, dict) else {}
        day = row.get("day")
        if day not in DAYS:
            raise invalid("time_windows", f"Window {i} needs a day.")
        try:
            start = hhmm(row, "start", f"Window {i} start")
            end = hhmm(row, "end", f"Window {i} end")
        except ApiProblem as err:
            raise invalid("time_windows", err.message) from None
        if end <= start:
            raise invalid("time_windows", f"Window {i}: the end must be later than the start.")
        windows.append((str(day), start, end))
    for a in windows:
        for b in windows:
            if a is not b and a[0] == b[0] and a[1] < b[2] and b[1] < a[2]:
                raise invalid("time_windows", f"Windows on {a[0]} overlap.")
    return windows


async def _levels(db: AsyncSession, body: Body) -> tuple[bool, list[uuid.UUID]]:
    """(teaches all levels, program ids); unknown ids are dropped."""
    raw = body.get("levels_taught")
    items: list[Any] = raw if isinstance(raw, list) else ["all"]
    if "all" in items:
        return True, []
    wanted: list[uuid.UUID] = []
    for item in items:
        try:
            key = uuid.UUID(item) if isinstance(item, str) else None
        except ValueError:
            key = None
        if key and key not in wanted:
            wanted.append(key)
    stmt = select(Program.id).where(Program.id.in_(wanted), Program.archived_at.is_(None))
    found = set((await db.execute(stmt)).scalars())
    programs = [p for p in wanted if p in found]
    if not programs:
        raise invalid("levels_taught", "Choose All levels, or at least one program.")
    return False, programs


async def _build_faculty(db: AsyncSession, body: Body, existing: Faculty | None) -> Values:
    name = text(body, "name", "Teacher name")
    keep = existing.department_id if existing else None
    department_id = await ref_optional(
        db, body, "department_id", "Department", Department, _keep(Department, keep)
    )
    employment_id = await ref_optional(
        db, body, "employment_type_id", "Employment type", EmploymentType
    )
    if department_id and await is_taken(
        db, Faculty, Faculty.name, name, existing.id if existing else None,
        Faculty.department_id == department_id,
    ):  # fmt: skip
        raise invalid("name", "This department already has a teacher with this name.")
    all_levels, programs = await _levels(db, body)
    can_teach_all = boolean(body, "can_teach_all")
    subjects = [] if can_teach_all else await id_list(db, body, "subject_ids", "subjects", Subject)
    values: Values = {
        "name": name,
        "department_id": department_id,
        "employment_type_id": employment_id,
        "teaches_all_levels": all_levels,
        "can_teach_all": can_teach_all,
        "_links": (programs, subjects, _parse_windows(body)),
    }
    if existing is None:
        values["is_active"] = True
    return values


async def _save_faculty_links(
    db: AsyncSession, row: Faculty, links: Any, request_id: uuid.UUID
) -> None:
    programs, subjects, windows = links
    await sync_links(
        db,
        FacultyLevel,
        FacultyLevel.faculty_id == row.id,
        lambda link: link.program_id,
        {p: {"faculty_id": row.id, "program_id": p} for p in programs},
        request_id,
    )
    await sync_links(
        db,
        FacultySubject,
        FacultySubject.faculty_id == row.id,
        lambda link: link.subject_id,
        {s: {"faculty_id": row.id, "subject_id": s} for s in subjects},
        request_id,
    )
    await sync_links(
        db,
        FacultyTimeWindow,
        FacultyTimeWindow.faculty_id == row.id,
        lambda link: (link.day, link.start_time, link.end_time),
        {
            (d, s, e): {"faculty_id": row.id, "day": d, "start_time": s, "end_time": e}
            for d, s, e in windows
        },
        request_id,
    )


async def _faculty_extras(db: AsyncSession, rows: list[Any]) -> dict[uuid.UUID, Values]:
    ids = [r.id for r in rows]
    out: dict[uuid.UUID, Values] = {
        r.id: {
            "levels_taught": ["all"] if r.teaches_all_levels else [],
            "subject_ids": [],
            "time_windows": [],
        }
        for r in rows
    }
    levels = select(FacultyLevel.faculty_id, FacultyLevel.program_id).where(
        FacultyLevel.archived_at.is_(None), FacultyLevel.faculty_id.in_(ids)
    ).order_by(FacultyLevel.id)  # fmt: skip
    for faculty_id, program_id in (await db.execute(levels)).all():
        if out[faculty_id]["levels_taught"] != ["all"]:
            out[faculty_id]["levels_taught"].append(str(program_id))
    subjects = select(FacultySubject.faculty_id, FacultySubject.subject_id).where(
        FacultySubject.archived_at.is_(None), FacultySubject.faculty_id.in_(ids)
    ).order_by(FacultySubject.id)  # fmt: skip
    for faculty_id, subject_id in (await db.execute(subjects)).all():
        out[faculty_id]["subject_ids"].append(str(subject_id))
    windows = select(FacultyTimeWindow).where(
        FacultyTimeWindow.archived_at.is_(None), FacultyTimeWindow.faculty_id.in_(ids)
    ).order_by(FacultyTimeWindow.id)  # fmt: skip
    for w in (await db.execute(windows)).scalars():
        out[w.faculty_id]["time_windows"].append(
            {"day": w.day, "start": fmt_time(w.start_time), "end": fmt_time(w.end_time)}
        )
    return out


def _faculty_row(r: Faculty) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "name": r.name,
        "department_id": str(r.department_id) if r.department_id else None,
        "employment_type_id": str(r.employment_type_id) if r.employment_type_id else None,
        "can_teach_all": r.can_teach_all,
        "is_active": r.is_active,
    }


def _faculty_slots(rid: uuid.UUID) -> Select[Any]:
    """Live slots in terms that are not archived (where a departure still matters)."""
    return live_count(
        ScheduleEntry, ScheduleEntry.faculty_id == rid, ScheduleEntry.term_id.in_(_live_term_ids())
    )


def _faculty_usage(rid: uuid.UUID) -> Usage:
    return [("scheduled slots", _faculty_slots(rid))]


async def _faculty_active_check(db: AsyncSession, row: Faculty, active: bool) -> None:
    if active:
        return
    slots = (await db.execute(_faculty_slots(row.id))).scalar_one()
    if slots > 0:
        noun = "scheduled slot" if slots == 1 else "scheduled slots"
        raise ApiProblem(
            409,
            f"This teacher has {slots} {noun}.",
            code="FACULTY_HAS_SLOTS",
            slotCount=slots,
        )


# ---------- rooms ----------


async def _build_room(db: AsyncSession, body: Body, existing: Room | None) -> Values:
    building_id = await ref(db, body, "building_id", "Building", Building)
    name = text(body, "name", "Room name", max_length=40)
    if await is_taken(
        db, Room, Room.name, name, existing.id if existing else None,
        Room.building_id == building_id,
    ):  # fmt: skip
        raise invalid("name", "Room name already exists in this building.")
    values: Values = {
        "building_id": building_id,
        "name": name,
        "room_type_id": await ref(db, body, "room_type_id", "Room type", RoomType),
        "capacity": _capacity(body),
    }
    if existing is None:
        values["is_active"] = True
    return values


def _capacity(body: Body) -> int:
    """Flowchart 17: "Capacity must be a whole number above 0"."""
    raw = body.get("capacity")
    if raw is None or raw == "":
        raise invalid("capacity", "Capacity is required.")
    try:
        number = float(raw) if not isinstance(raw, bool) else 0.0
    except (TypeError, ValueError):
        number = 0.0
    if number != number or number != int(number) or number < 1:
        raise invalid("capacity", "Capacity must be a whole number above 0.")
    return integer(body, "capacity", "Capacity", minimum=1, maximum=2000)


def _room_row(r: Room) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "building_id": str(r.building_id),
        "name": r.name,
        "room_type_id": str(r.room_type_id),
        "capacity": r.capacity,
        "is_active": r.is_active,
    }


def _room_usage(rid: uuid.UUID) -> Usage:
    slots = live_count(
        ScheduleEntry, or_(ScheduleEntry.room_id == rid, ScheduleEntry.standby_room_id == rid)
    )
    return [
        ("scheduled slots", slots),
        ("priority rules", live_count(RoomPriorityRule, RoomPriorityRule.room_id == rid)),
    ]


# ---------- room priority rules ----------


async def _build_rule(db: AsyncSession, body: Body, existing: RoomPriorityRule | None) -> Values:
    if existing:
        room_id = existing.room_id
    else:
        room_id = await ref(db, body, "room_id", "Room", Room, Room.is_active.is_(True))
    keep = existing.department_id if existing else None
    department_id = await ref(
        db, body, "department_id", "Department", Department, _keep(Department, keep)
    )
    day = body.get("day")
    if day not in DAYS:
        raise invalid("day", "Choose a day.")
    start = hhmm(body, "start_time", "Start time")
    end = hhmm(body, "end_time", "End time")
    end_after_start(start, end)
    stmt = select(RoomPriorityRule).where(
        RoomPriorityRule.archived_at.is_(None),
        RoomPriorityRule.room_id == room_id,
        RoomPriorityRule.day == day,
        RoomPriorityRule.start_time < end,
        RoomPriorityRule.end_time > start,
    )
    if existing:
        stmt = stmt.where(RoomPriorityRule.id != existing.id)
    clash = (await db.execute(stmt.order_by(RoomPriorityRule.id).limit(1))).scalar_one_or_none()
    if clash:
        raise invalid(
            "start_time",
            "This room already has a priority rule that overlaps that time "
            f"({clash.day} {fmt_time(clash.start_time)}–{fmt_time(clash.end_time)}).",
        )
    return {
        "room_id": room_id,
        "department_id": department_id,
        "day": str(day),
        "start_time": start,
        "end_time": end,
    }


def _rule_row(r: RoomPriorityRule) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "room_id": str(r.room_id),
        "department_id": str(r.department_id),
        "day": r.day,
        "start_time": fmt_time(r.start_time),
        "end_time": fmt_time(r.end_time),
    }


async def create_priority_rules(db: AsyncSession, body: Body) -> dict[str, Any]:
    """One rule per chosen day, all or nothing (flowchart 17A, note 1)."""
    raw = body.get("days")
    days = [d for d in dict.fromkeys(raw if isinstance(raw, list) else []) if d in DAYS]
    if not days:
        raise invalid("days", "Choose at least one day.")
    rows = [RoomPriorityRule(**await _build_rule(db, {**body, "day": d}, None)) for d in days]
    db.add_all(rows)
    await db.flush()
    for row in rows:
        await db.refresh(row)
    return {"rows": [_rule_row(r) for r in rows]}


# ---------- teacher priority per subject ----------


def _priority_row(r: SubjectTeacherPriority) -> dict[str, Any]:
    return {"subject_id": str(r.subject_id), "faculty_id": str(r.faculty_id), "rank": r.rank}


async def _live_subject(db: AsyncSession, raw_id: str) -> uuid.UUID:
    missing = ApiProblem(404, "That subject does not exist.")
    try:
        key = uuid.UUID(raw_id)
    except ValueError:
        raise missing from None
    stmt = select(Subject.id).where(Subject.id == key, Subject.archived_at.is_(None))
    if (await db.execute(stmt)).scalar_one_or_none() is None:
        raise missing
    return key


async def _priority_rows(db: AsyncSession, subject_id: uuid.UUID) -> list[dict[str, Any]]:
    stmt = (
        select(SubjectTeacherPriority)
        .where(
            SubjectTeacherPriority.archived_at.is_(None),
            SubjectTeacherPriority.subject_id == subject_id,
        )
        .order_by(SubjectTeacherPriority.rank)
    )
    return [_priority_row(r) for r in (await db.execute(stmt)).scalars()]


async def get_teacher_priority(db: AsyncSession, raw_id: str) -> dict[str, Any]:
    return {"rows": await _priority_rows(db, await _live_subject(db, raw_id))}


async def set_teacher_priority(
    db: AsyncSession, raw_id: str, body: Body, request_id: str
) -> dict[str, Any]:
    """Replace a subject's ranked teacher list (rank 1 first); replaced ranks are archived."""
    subject_id = await _live_subject(db, raw_id)
    raw = body.get("faculty_ids")
    if not isinstance(raw, list) or not all(isinstance(v, str) for v in raw):
        raise ApiProblem(400, 'Body must be { "faculty_ids": string[] }.')
    if len(set(raw)) != len(raw):
        raise invalid("faculty_ids", "A teacher can only appear once in the ranking.")
    only_active = invalid("faculty_ids", "Only active teachers can be ranked.")
    try:
        ids = [uuid.UUID(v) for v in raw]
    except ValueError:
        raise only_active from None
    if ids:
        stmt = select(Faculty.id).where(
            Faculty.id.in_(ids), Faculty.archived_at.is_(None), Faculty.is_active.is_(True)
        )
        if len(set((await db.execute(stmt)).scalars())) != len(ids):
            raise only_active
    await sync_links(
        db,
        SubjectTeacherPriority,
        SubjectTeacherPriority.subject_id == subject_id,
        lambda link: (link.faculty_id, link.rank),
        {
            (fid, rank): {"subject_id": subject_id, "faculty_id": fid, "rank": rank}
            for rank, fid in enumerate(ids, start=1)
        },
        uuid.UUID(request_id),
    )
    return {"rows": await _priority_rows(db, subject_id)}


# ---------- curriculum (read only here; imports are B3) ----------


async def get_curriculum(db: AsyncSession, raw_id: str) -> dict[str, Any]:
    try:
        course_id = uuid.UUID(raw_id)
    except ValueError:
        raise ApiProblem(404, NOT_FOUND) from None
    course = select(Course.id).where(Course.id == course_id, Course.archived_at.is_(None))
    if (await db.execute(course)).scalar_one_or_none() is None:
        raise ApiProblem(404, NOT_FOUND)
    versions = list(
        (
            await db.execute(
                select(CurriculumVersion)
                .where(
                    CurriculumVersion.archived_at.is_(None),
                    CurriculumVersion.course_id == course_id,
                )
                .order_by(CurriculumVersion.effective_year.desc(), CurriculumVersion.id)
            )
        ).scalars()
    )
    rows = (
        await db.execute(
            select(Curriculum)
            .where(
                Curriculum.archived_at.is_(None),
                Curriculum.version_id.in_([v.id for v in versions]),
            )
            .order_by(Curriculum.id)
        )
    ).scalars()
    return {
        "versions": [
            {"id": str(v.id), "course_id": str(v.course_id), "effective_year": v.effective_year}
            for v in versions
        ],
        "rows": [
            {
                "id": str(c.id),
                "version_id": str(c.version_id),
                "course_id": str(course_id),
                "subject_id": str(c.subject_id),
                "year_level": c.year_level,
                "semester_type_id": str(c.semester_type_id),
            }
            for c in rows
        ],
    }


STAFF_RESOURCES: dict[str, ResourceDef] = {
    "faculties": ResourceDef(
        model=Faculty,
        serialize=_faculty_row,
        build=_build_faculty,
        usage=_faculty_usage,
        deletable=False,
        deactivatable=True,
        extras=_faculty_extras,
        after_save=lambda db, row, links, rid: _save_faculty_links(db, row, links, rid),
        active_check=_faculty_active_check,
        conflicts={
            "uq_faculties_department_name": (
                "name",
                "This department already has a teacher with this name.",
            )
        },
    ),
    "rooms": ResourceDef(
        model=Room,
        serialize=_room_row,
        build=_build_room,
        usage=_room_usage,
        deletable=False,
        deactivatable=True,
        conflicts={
            "uq_rooms_building_name": (
                "name",
                "Room name already exists in this building.",
            )
        },
    ),
    "room-priority-rules": ResourceDef(
        model=RoomPriorityRule,
        serialize=_rule_row,
        build=_build_rule,
        usage=lambda rid: [],
        deletable=True,
        deactivatable=False,
    ),
}
