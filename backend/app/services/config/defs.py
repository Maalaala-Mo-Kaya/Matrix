"""The resource table of the Configuration API (`/api/config/{resource}`).

B2b registers courses, blocks, subjects, faculties, rooms, room-priority-rules and
tesda-batches by adding entries to `RESOURCES`. A resource that is not in the table answers
with the 404 envelope.
"""

import uuid
from typing import Any

from sqlalchemy import Select, exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.academic import Block, Course, Curriculum, Subject, SubjectSemester
from app.models.faculty import Faculty, Room, RoomPriorityRule
from app.models.reference import (
    AcademicTerm,
    Building,
    Department,
    EmploymentType,
    SemesterType,
    TimeShift,
)
from app.models.schedule import ScheduleEntry
from app.schemas.base import iso
from app.services.config.academic import ACADEMIC_RESOURCES
from app.services.config.base import (
    Body,
    ResourceDef,
    Values,
    end_after_start,
    fmt_time,
    hhmm,
    integer,
    invalid,
    is_taken,
    live_count,
    ref,
    text,
)
from app.services.config.staff import STAFF_RESOURCES
from app.services.tesda.room_removal import remove_building_rooms, restore_building_rooms

Usage = list[tuple[str, Select[Any]]]


def term_row(t: AcademicTerm) -> dict[str, Any]:
    return {
        "id": str(t.id),
        "academic_year": t.academic_year,
        "semester_type_id": str(t.semester_type_id),
        "is_archived": t.is_archived,
        "finalized_at": iso(t.finalized_at) if t.finalized_at else None,
    }


# ---------- semester-types ----------


async def _build_semester_type(
    db: AsyncSession, body: Body, existing: SemesterType | None
) -> Values:
    own = existing.id if existing else None
    name = text(body, "name", "Semester name", max_length=40)
    order = integer(body, "sort_order", "Order in the year", minimum=1, maximum=99)
    aliases = text(body, "aliases", "Other words", max_length=200, optional=True)
    if await is_taken(db, SemesterType, SemesterType.name, name, own):
        raise invalid("name", "A semester type with this name already exists.")
    if existing:
        return {"name": name, "sort_order": order, "aliases": aliases}
    code = text(body, "code", "Semester code", max_length=3).upper()
    if await is_taken(db, SemesterType, SemesterType.code, code, None):
        raise invalid("code", "A semester type with this code already exists.")
    return {
        "name": name,
        "code": code,
        "sort_order": order,
        "aliases": aliases,
        "is_active": True,
    }


def _semester_type_row(r: SemesterType) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "name": r.name,
        "code": r.code,
        "sort_order": r.sort_order,
        "aliases": r.aliases,
        "is_active": r.is_active,
    }


def _semester_type_usage(rid: uuid.UUID) -> Usage:
    return [
        ("terms", live_count(AcademicTerm, AcademicTerm.semester_type_id == rid)),
        ("blocks", live_count(Block, Block.semester_type_id == rid)),
        ("curriculum rows", live_count(Curriculum, Curriculum.semester_type_id == rid)),
        ("subjects", live_count(SubjectSemester, SubjectSemester.semester_type_id == rid)),
    ]


# ---------- terms ----------


async def _guard_term(db: AsyncSession, existing: AcademicTerm | None) -> str | None:
    if existing is None:
        return None
    if existing.is_archived:
        return "Archived terms are read-only."
    stmt = select(
        exists().where(ScheduleEntry.term_id == existing.id, ScheduleEntry.archived_at.is_(None))
    )
    if (await db.execute(stmt)).scalar_one():
        return "This term already has a generated schedule, so it can no longer be edited."
    return None


async def _build_term(db: AsyncSession, body: Body, existing: AcademicTerm | None) -> Values:
    raw = text(body, "academic_year", "Academic year", max_length=9)
    years = raw.split("-")
    if (
        len(years) != 2
        or not all(y.isascii() and y.isdigit() and len(y) == 4 for y in years)
        or int(years[1]) != int(years[0]) + 1
    ):
        raise invalid("academic_year", "Use the form 2025-2026 (consecutive years).")
    keep = existing.semester_type_id if existing else None
    type_id = await ref(
        db,
        body,
        "semester_type_id",
        "Semester type",
        SemesterType,
        or_(SemesterType.is_active, SemesterType.id == keep),
    )
    clash = select(
        exists().where(
            AcademicTerm.archived_at.is_(None),
            AcademicTerm.academic_year == raw,
            AcademicTerm.semester_type_id == type_id,
            *([AcademicTerm.id != existing.id] if existing else []),
        )
    )
    if (await db.execute(clash)).scalar_one():
        raise invalid(
            "semester_type_id", "A term with this academic year and semester already exists."
        )
    values: Values = {"academic_year": raw, "semester_type_id": type_id}
    if existing is None:
        values["is_archived"] = False
    return values


def _term_usage(rid: uuid.UUID) -> Usage:
    return [("scheduled slots", live_count(ScheduleEntry, ScheduleEntry.term_id == rid))]


# ---------- buildings ----------


async def _build_building(db: AsyncSession, body: Body, existing: Building | None) -> Values:
    name = text(body, "name", "Building name")
    if await is_taken(db, Building, Building.name, name, existing.id if existing else None):
        raise invalid("name", "A building with this name already exists.")
    return {"name": name}


def _building_usage(rid: uuid.UUID) -> Usage:
    in_building = select(Room.id).where(Room.building_id == rid, Room.archived_at.is_(None))
    return [
        ("rooms", live_count(Room, Room.building_id == rid)),
        ("priority rules", live_count(RoomPriorityRule, RoomPriorityRule.room_id.in_(in_building))),
        (
            "scheduled slots",
            live_count(
                ScheduleEntry,
                or_(
                    ScheduleEntry.room_id.in_(in_building),
                    ScheduleEntry.standby_room_id.in_(in_building),
                ),
            ),
        ),
    ]


# ---------- time-shifts ----------


async def _build_time_shift(db: AsyncSession, body: Body, existing: TimeShift | None) -> Values:
    name = text(body, "name", "Shift name", max_length=40)
    start = hhmm(body, "start_time", "Start time")
    end = hhmm(body, "end_time", "End time")
    end_after_start(start, end)
    if await is_taken(db, TimeShift, TimeShift.name, name, existing.id if existing else None):
        raise invalid("name", "A shift with this name already exists.")
    return {"name": name, "start_time": start, "end_time": end}


def _time_shift_usage(rid: uuid.UUID) -> Usage:
    return [("blocks", live_count(Block, Block.time_shift_id == rid))]


# ---------- employment-types ----------


async def _build_employment_type(
    db: AsyncSession, body: Body, existing: EmploymentType | None
) -> Values:
    name = text(body, "name", "Employment type", max_length=60)
    low = integer(body, "min_units", "Minimum units", minimum=0, maximum=99)
    high = integer(body, "max_units", "Maximum units", minimum=0, maximum=99)
    if low > high:
        raise invalid("max_units", "Maximum units must be at least the minimum units.")
    own = existing.id if existing else None
    if await is_taken(db, EmploymentType, EmploymentType.name, name, own):
        raise invalid("name", "An employment type with this name already exists.")
    return {"name": name, "min_units": low, "max_units": high}


def _employment_type_usage(rid: uuid.UUID) -> Usage:
    return [("teachers", live_count(Faculty, Faculty.employment_type_id == rid))]


# ---------- departments ----------


async def _build_department(db: AsyncSession, body: Body, existing: Department | None) -> Values:
    name = text(body, "name", "Department name")
    if await is_taken(db, Department, Department.name, name, existing.id if existing else None):
        raise invalid("name", "A department with this name already exists.")
    return {"name": name} if existing else {"name": name, "is_active": True}


def _department_usage(rid: uuid.UUID) -> Usage:
    return [
        ("courses", live_count(Course, Course.department_id == rid)),
        ("teachers", live_count(Faculty, Faculty.department_id == rid)),
        (
            "room priority rules",
            live_count(RoomPriorityRule, RoomPriorityRule.department_id == rid),
        ),
        ("subjects", live_count(Subject, Subject.department_id == rid)),
    ]


RESOURCES: dict[str, ResourceDef] = {
    "semester-types": ResourceDef(
        model=SemesterType,
        serialize=_semester_type_row,
        build=_build_semester_type,
        usage=_semester_type_usage,
        deletable=True,
        deactivatable=True,
        conflicts={
            "uq_semester_types_name": ("name", "A semester type with this name already exists."),
            "uq_semester_types_code": ("code", "A semester type with this code already exists."),
        },
    ),
    "terms": ResourceDef(
        model=AcademicTerm,
        serialize=term_row,
        build=_build_term,
        usage=_term_usage,
        deletable=False,
        deactivatable=False,
        guard=_guard_term,
        conflicts={
            "uq_academic_terms_year_semester": (
                "semester_type_id",
                "A term with this academic year and semester already exists.",
            )
        },
    ),
    "buildings": ResourceDef(
        model=Building,
        serialize=lambda r: {"id": str(r.id), "name": r.name},
        build=_build_building,
        usage=_building_usage,
        deletable=True,
        deactivatable=False,
        cascades=True,
        on_archive=remove_building_rooms,
        on_restore=restore_building_rooms,
        conflicts={"uq_buildings_name": ("name", "A building with this name already exists.")},
    ),
    "time-shifts": ResourceDef(
        model=TimeShift,
        serialize=lambda r: {
            "id": str(r.id),
            "name": r.name,
            "start_time": fmt_time(r.start_time),
            "end_time": fmt_time(r.end_time),
        },
        build=_build_time_shift,
        usage=_time_shift_usage,
        deletable=True,
        deactivatable=False,
        conflicts={"uq_time_shifts_name": ("name", "A shift with this name already exists.")},
    ),
    "employment-types": ResourceDef(
        model=EmploymentType,
        serialize=lambda r: {
            "id": str(r.id),
            "name": r.name,
            "min_units": r.min_units,
            "max_units": r.max_units,
        },
        build=_build_employment_type,
        usage=_employment_type_usage,
        deletable=True,
        deactivatable=False,
        conflicts={
            "uq_employment_types_name": (
                "name",
                "An employment type with this name already exists.",
            )
        },
    ),
    "departments": ResourceDef(
        model=Department,
        serialize=lambda r: {"id": str(r.id), "name": r.name, "is_active": r.is_active},
        build=_build_department,
        usage=_department_usage,
        deletable=True,
        deactivatable=True,
        conflicts={"uq_departments_name": ("name", "A department with this name already exists.")},
    ),
}

RESOURCES.update(ACADEMIC_RESOURCES)
RESOURCES.update(STAFF_RESOURCES)
