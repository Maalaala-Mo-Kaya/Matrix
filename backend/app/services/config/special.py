"""Configuration routes that are not plain resources: lookups, programs, unit rules, room types."""

import uuid
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from sqlalchemy import inspect as sa_inspect
from sqlalchemy import select, union
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.models.academic import Block, Course, Subject, TesdaBatch
from app.models.faculty import Faculty, Room
from app.models.reference import (
    AcademicTerm,
    Building,
    Department,
    EmploymentType,
    Program,
    RoomType,
    SemesterType,
    TimeShift,
    UnitRule,
)
from app.services.config.base import Body, integer, invalid, is_taken, text
from app.services.config.defs import RESOURCES, term_row
from app.services.hub import workspace_term_id


def _program_row(p: Program) -> dict[str, Any]:
    return {"id": str(p.id), "name": p.name, "min_year": p.min_year, "max_year": p.max_year}


def _unit_rule_row(r: UnitRule) -> dict[str, Any]:
    return {"unit_type": r.unit_type, "hours_per_unit": float(r.hours_per_unit)}


async def _rows(db: AsyncSession, model: Any, *order: Any) -> list[Any]:
    # The primary key breaks ties; unit_rules is keyed by unit_type, not id.
    pk = sa_inspect(model).primary_key
    stmt = select(model).where(model.archived_at.is_(None)).order_by(*order, *pk)
    return list((await db.execute(stmt)).scalars())


async def _unit_rules(db: AsyncSession) -> list[dict[str, Any]]:
    # 'lecture' sorts after 'lab', so descending puts lecture first.
    rules = await _rows(db, UnitRule, UnitRule.unit_type.desc())
    return [_unit_rule_row(r) for r in rules]


async def lookups(db: AsyncSession) -> dict[str, Any]:
    """Everything the forms need for their dropdowns, in one call."""

    def plain(name: str, rows: list[Any]) -> list[dict[str, Any]]:
        return [RESOURCES[name].serialize(r) for r in rows]

    workspace_id = await workspace_term_id(db)
    workspace = await db.get(AcademicTerm, workspace_id) if workspace_id else None
    room_types = await _rows(db, RoomType)
    return {
        "semester_types": plain("semester-types", await _rows(db, SemesterType)),
        "departments": plain("departments", await _rows(db, Department)),
        "programs": [_program_row(p) for p in await _rows(db, Program)],
        "courses": plain("courses", await _rows(db, Course)),
        "time_shifts": plain("time-shifts", await _rows(db, TimeShift)),
        "buildings": plain("buildings", await _rows(db, Building)),
        "room_types": [{"id": str(r.id), "name": r.name} for r in room_types],
        "rooms": plain("rooms", await _rows(db, Room)),
        "employment_types": plain("employment-types", await _rows(db, EmploymentType)),
        "subjects": [
            {
                "id": str(s.id),
                "code": s.code,
                "title": s.title,
                "is_active": s.is_active,
                "lecture_units": s.lecture_units,
                "lab_units": s.lab_units,
            }
            for s in await _rows(db, Subject)
        ],
        "faculties": [
            {
                "id": str(f.id),
                "name": f.name,
                "department_id": str(f.department_id) if f.department_id else None,
                "is_active": f.is_active,
            }
            for f in await _rows(db, Faculty)
        ],
        "unit_rules": await _unit_rules(db),
        "workspace_term": term_row(workspace) if workspace else None,
    }


async def update_program(db: AsyncSession, raw_id: str, body: Body) -> dict[str, Any]:
    """A program's year range cannot shrink past a year level that blocks or batches use."""
    missing = ApiProblem(404, "That program does not exist.")
    try:
        key = uuid.UUID(raw_id)
    except ValueError:
        raise missing from None
    stmt = select(Program).where(Program.id == key, Program.archived_at.is_(None))
    program = (await db.execute(stmt)).scalar_one_or_none()
    if program is None:
        raise missing
    low = integer(body, "min_year", "Lowest year level", minimum=1, maximum=20)
    high = integer(body, "max_year", "Highest year level", minimum=1, maximum=20)
    if low > high:
        raise invalid("max_year", "The highest year level must be at least the lowest.")

    live = (Course.archived_at.is_(None), Course.program_id == key)
    in_blocks = (
        select(Block.year_level)
        .join(Course, Course.id == Block.course_id)
        .where(Block.archived_at.is_(None), *live)
    )
    in_batches = (
        select(TesdaBatch.year_level)
        .join(Course, Course.id == TesdaBatch.course_id)
        .where(TesdaBatch.archived_at.is_(None), *live)
    )
    used = (await db.execute(union(in_blocks, in_batches))).scalars().all()
    outside = [y for y in used if y < low or y > high]
    if outside:
        first = min(outside)
        verb = " and others are" if any(y != outside[0] for y in outside) else " is"
        raise invalid("min_year", f"Year level {first}{verb} still used by blocks or batches.")
    program.min_year = low
    program.max_year = high
    await db.flush()
    return {"row": _program_row(program)}


async def get_unit_rules(db: AsyncSession) -> dict[str, Any]:
    return {"rows": await _unit_rules(db)}


def _hours(body: Body, key: str, label: str) -> Decimal:
    """More than 0 and at most 10, kept to the 2 decimals the column stores."""
    message = f"Hours per {label} unit must be more than 0 and at most 10."
    try:
        value = Decimal(str(body.get(key))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except InvalidOperation, ValueError:
        raise invalid(key, message) from None
    if not (Decimal(0) < value <= Decimal(10)):
        raise invalid(key, message)
    return value


async def update_unit_rules(db: AsyncSession, body: Body) -> dict[str, Any]:
    values = {"lecture": _hours(body, "lecture", "lecture"), "lab": _hours(body, "lab", "lab")}
    for unit_type, hours in values.items():
        stmt = pg_insert(UnitRule).values(unit_type=unit_type, hours_per_unit=hours)
        await db.execute(
            stmt.on_conflict_do_update(
                index_elements=[UnitRule.unit_type],
                set_={"hours_per_unit": hours, "archived_at": None, "archived_request_id": None},
            )
        )
    return {"rows": [{"unit_type": k, "hours_per_unit": float(v)} for k, v in values.items()]}


async def create_room_type(db: AsyncSession, body: Body) -> dict[str, Any]:
    name = text(body, "name", "Room type", max_length=40)
    if await is_taken(db, RoomType, RoomType.name, name, None):
        raise invalid("name", "Room type already exists. Select it from the list.")
    row = RoomType(name=name)
    db.add(row)
    try:
        await db.flush()
    except IntegrityError as exc:
        if "uq_room_types_name" in str(exc.orig):
            raise invalid("name", "Room type already exists. Select it from the list.") from exc
        raise
    return {"row": {"id": str(row.id), "name": row.name}}
