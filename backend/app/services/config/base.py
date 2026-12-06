"""Shared pieces of the Configuration API: field validators, uniqueness, `ResourceDef`.

Validators raise `ApiProblem(400, message, field)` with the same field keys and wording as the
original configuration rules, so the forms show consistent errors.
"""

import math
import re
import uuid
from collections.abc import Awaitable, Callable, Hashable
from dataclasses import dataclass, field
from datetime import time
from typing import Any

from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.core.security import utcnow

Body = dict[str, Any]
Values = dict[str, Any]

NOT_FOUND = "That record no longer exists."


def norm(value: str) -> str:
    """Trim, collapse inner whitespace, lowercase: the key uniqueness compares on."""
    return " ".join(value.split()).lower()


def invalid(field_key: str, message: str) -> ApiProblem:
    return ApiProblem(400, message, field_key)


def text(body: Body, key: str, label: str, *, max_length: int = 120, optional: bool = False) -> str:
    raw = body.get(key)
    value = " ".join(raw.split()) if isinstance(raw, str) else ""
    if not value:
        if optional:
            return ""
        raise invalid(key, f"{label} is required.")
    if len(value) > max_length:
        raise invalid(key, f"{label} must be at most {max_length} characters.")
    return value


def integer_optional(
    body: Body, key: str, label: str, *, minimum: int = 0, maximum: int = 100000
) -> int | None:
    if body.get(key) is None or body.get(key) == "":
        return None
    return integer(body, key, label, minimum=minimum, maximum=maximum)


def boolean(body: Body, key: str) -> bool:
    return body.get(key) is True


def integer(body: Body, key: str, label: str, *, minimum: int = 0, maximum: int = 100000) -> int:
    raw = body.get(key)
    if raw is None or raw == "":
        raise invalid(key, f"{label} is required.")
    try:
        number = float(raw) if not isinstance(raw, bool) else float(int(raw))
    except TypeError, ValueError:
        raise invalid(key, f"{label} must be a whole number.") from None
    if not math.isfinite(number) or number != int(number):
        raise invalid(key, f"{label} must be a whole number.")
    value = int(number)
    if value < minimum or value > maximum:
        if maximum >= 100000:
            raise invalid(key, f"{label} must be {minimum} or more.")
        raise invalid(key, f"{label} must be between {minimum} and {maximum}.")
    return value


_HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def hhmm(body: Body, key: str, label: str) -> time:
    raw = body.get(key)
    if raw is None or raw == "":
        raise invalid(key, f"{label} is required.")
    if not isinstance(raw, str) or not _HHMM.match(raw):
        raise invalid(key, f"{label} must be a time (HH:MM).")
    return time(int(raw[:2]), int(raw[3:]))


def end_after_start(start: time, end: time, key: str = "end_time") -> None:
    if end <= start:
        raise invalid(key, "The end time must be later than the start time.")


def fmt_time(value: time) -> str:
    return value.strftime("%H:%M")


async def _find_ref(
    db: AsyncSession, body: Body, key: str, label: str, model: Any, where: tuple[Any, ...]
) -> uuid.UUID | None:
    raw = body.get(key)
    if raw is None or raw == "":
        return None
    missing = invalid(key, f"That {label.lower()} does not exist.")
    if not isinstance(raw, str):
        raise missing
    try:
        target = uuid.UUID(raw)
    except ValueError:
        raise missing from None
    stmt = select(model.id).where(model.id == target, model.archived_at.is_(None), *where)
    if (await db.execute(stmt)).scalar_one_or_none() is None:
        raise missing
    return target


async def ref(
    db: AsyncSession, body: Body, key: str, label: str, model: Any, *where: ColumnElement[bool]
) -> uuid.UUID:
    """A required reference to a live row of `model` (extra `where` narrows the choices)."""
    found = await _find_ref(db, body, key, label, model, where)
    if found is None:
        raise invalid(key, f"Choose a {label.lower()}.")
    return found


async def ref_optional(
    db: AsyncSession, body: Body, key: str, label: str, model: Any, *where: ColumnElement[bool]
) -> uuid.UUID | None:
    return await _find_ref(db, body, key, label, model, where)


async def id_list(
    db: AsyncSession, body: Body, key: str, label: str, model: Any
) -> list[uuid.UUID]:
    """A de-duplicated list of ids that all name live rows of `model` (missing key = empty)."""
    raw = body.get(key)
    if raw is None:
        return []
    bad = invalid(key, f"Some {label} do not exist.")
    if not isinstance(raw, list):
        raise bad
    ids: list[uuid.UUID] = []
    for item in raw:
        try:
            value = uuid.UUID(item) if isinstance(item, str) else None
        except ValueError:
            value = None
        if value is None:
            raise bad
        if value not in ids:
            ids.append(value)
    if ids:
        stmt = select(func.count()).where(model.id.in_(ids), model.archived_at.is_(None))
        if (await db.execute(stmt)).scalar_one() != len(ids):
            raise bad
    return ids


async def is_taken(
    db: AsyncSession,
    model: Any,
    column: Any,
    value: str,
    exclude_id: uuid.UUID | None,
    *where: ColumnElement[bool],
) -> bool:
    """True when a LIVE row other than `exclude_id` has `value` in `column` (compared by `norm`)."""
    stmt = select(model.id).where(
        model.archived_at.is_(None), func.lower(column) == norm(value), *where
    )
    if exclude_id is not None:
        stmt = stmt.where(model.id != exclude_id)
    return (await db.execute(stmt.limit(1))).first() is not None


def live_count(model: Any, *where: ColumnElement[bool]) -> Select[Any]:
    return select(func.count()).select_from(model).where(model.archived_at.is_(None), *where)


@dataclass(frozen=True)
class ResourceDef:
    """One configuration tab: how to read, validate, guard and archive its rows."""

    model: Any
    serialize: Callable[[Any], dict[str, Any]]
    # Validates the body and returns the column values to write; `existing` is None on create.
    build: Callable[[AsyncSession, Body, Any | None], Awaitable[Values]]
    # (label, count statement) pairs of live rows that refer to the record, in message order.
    usage: Callable[[uuid.UUID], list[tuple[str, Select[Any]]]]
    deletable: bool
    deactivatable: bool
    guard: Callable[[AsyncSession, Any | None], Awaitable[str | None]] | None = None
    # Unique index name -> (field, message): the race backstop for `is_taken`.
    conflicts: dict[str, tuple[str, str]] = field(default_factory=dict)
    order: tuple[Any, ...] = ()
    # Extra keys per row id (link-table arrays), read for a whole list in one query per table.
    extras: Callable[[AsyncSession, list[Any]], Awaitable[dict[uuid.UUID, Values]]] | None = None
    # `build` returns link data under `_links`; this writes it once the row is flushed
    # (db, row, links, request_id) and archives link rows that left the set.
    after_save: Callable[[AsyncSession, Any, Any, uuid.UUID], Awaitable[None]] | None = None
    # Raises ApiProblem to refuse switching the record to `active` (db, row, active).
    active_check: Callable[[AsyncSession, Any, bool], Awaitable[None]] | None = None
    # Runs after the row itself is archived (db, row, request_id).
    on_archive: Callable[[AsyncSession, Any, uuid.UUID], Awaitable[None]] | None = None
    # Delete is not blocked by records that refer to this one; `on_archive` deals with them
    # (buildings: their rooms go and the slots become Problem Reports items).
    cascades: bool = False
    # Runs after a deleted row is restored by re-creating it (db, row, its old archived request id).
    on_restore: Callable[[AsyncSession, Any, uuid.UUID], Awaitable[None]] | None = None


async def sync_links(
    db: AsyncSession,
    model: Any,
    parent: ColumnElement[bool],
    key_of: Callable[[Any], Hashable],
    wanted: dict[Hashable, Values],
    request_id: uuid.UUID,
) -> None:
    """Make the live link rows of one parent equal `wanted` (key -> column values).

    Rows that left the set are archived (never deleted); unchanged ones stay; new ones are
    inserted. Archiving is flushed first so the live-only unique indexes never see both.
    """
    stmt = select(model).where(model.archived_at.is_(None), parent)
    kept: set[Hashable] = set()
    for link in (await db.execute(stmt)).scalars():
        key = key_of(link)
        if key in wanted and key not in kept:
            kept.add(key)
        else:
            link.archived_at = utcnow()
            link.archived_request_id = request_id
    await db.flush()
    db.add_all(model(**values) for key, values in wanted.items() if key not in kept)
    await db.flush()
