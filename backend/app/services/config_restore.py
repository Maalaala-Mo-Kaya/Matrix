"""Re-creating an item that exists as inactive or deleted restores that row.

Rows are never deleted (ADR-M07), so a deleted or deactivated item is still in the table.
When the same item is created again, the old row comes back, not a second row.

`RESTORE_KEYS` holds, per resource, how to recognise "the same item" from a create request body.
A key returns `None` when the body does not name the item fully; the normal create path then runs
and reports the validation error. Blocks and room priority rules have no user-chosen identity
(block letters are assigned by the server), so they are not listed.
"""

import uuid
from collections.abc import Callable
from typing import Any

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.academic import Course, Subject
from app.models.faculty import Faculty, Room
from app.models.reference import Building, Department, EmploymentType, SemesterType, TimeShift
from app.services.config_base import Body, norm

Key = Callable[[Body], list[ColumnElement[bool]] | None]


def _text(body: Body, key: str) -> str | None:
    raw = body.get(key)
    if isinstance(raw, str) and raw.strip():
        return raw
    return None


def _uuid(body: Body, key: str) -> uuid.UUID | None:
    raw = body.get(key)
    try:
        return uuid.UUID(raw) if isinstance(raw, str) else None
    except ValueError:
        return None


def _by_name(model: Any) -> Key:
    def key(body: Body) -> list[ColumnElement[bool]] | None:
        name = _text(body, "name")
        return None if name is None else [func.lower(model.name) == norm(name)]

    return key


def _semester_type(body: Body) -> list[ColumnElement[bool]] | None:
    name, code = _text(body, "name"), _text(body, "code")
    options: list[ColumnElement[bool]] = []
    if name:
        options.append(func.lower(SemesterType.name) == norm(name))
    if code:
        options.append(func.lower(SemesterType.code) == code.strip().lower())
    return [or_(*options)] if options else None


def _course(body: Body) -> list[ColumnElement[bool]] | None:
    code = _text(body, "code")
    return None if code is None else [Course.code == code.strip().upper()]


def _subject(body: Body) -> list[ColumnElement[bool]] | None:
    code, title = _text(body, "code"), _text(body, "title")
    options: list[ColumnElement[bool]] = []
    if code:
        squashed = func.upper(func.replace(Subject.code, " ", ""))
        options.append(squashed == code.replace(" ", "").upper())
    if title:
        options.append(func.lower(Subject.title) == norm(title))
    return [or_(*options)] if options else None


def _faculty(body: Body) -> list[ColumnElement[bool]] | None:
    name, department = _text(body, "name"), _uuid(body, "department_id")
    if name is None or department is None:
        return None
    return [Faculty.department_id == department, func.lower(Faculty.name) == norm(name)]


def _room(body: Body) -> list[ColumnElement[bool]] | None:
    name, building = _text(body, "name"), _uuid(body, "building_id")
    if name is None or building is None:
        return None
    return [Room.building_id == building, func.lower(Room.name) == norm(name)]


RESTORE_KEYS: dict[str, Key] = {
    "semester-types": _semester_type,
    "buildings": _by_name(Building),
    "time-shifts": _by_name(TimeShift),
    "employment-types": _by_name(EmploymentType),
    "departments": _by_name(Department),
    "courses": _course,
    "subjects": _subject,
    "faculties": _faculty,
    "rooms": _room,
}


async def find_dormant(db: AsyncSession, name: str, model: Any, body: Body) -> Any | None:
    """The inactive or deleted row the body names, or None when there is none to restore.

    None is also returned when an active row already has the identity: the normal create path then
    raises its "already exists" error.
    """
    key = RESTORE_KEYS.get(name)
    where = key(body) if key else None
    if where is None:
        return None
    rows = list((await db.execute(select(model).where(*where))).scalars())
    if any(r.archived_at is None and getattr(r, "is_active", True) for r in rows):
        return None
    if not rows:
        return None
    # A row that is still listed (inactive) wins over deleted ones; among deleted, the newest.
    listed = [r for r in rows if r.archived_at is None]
    return listed[0] if listed else max(rows, key=lambda r: r.archived_at)
