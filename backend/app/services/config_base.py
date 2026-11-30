"""Shared pieces of the Configuration API: field validators, uniqueness, `ResourceDef`.

Validators raise `ApiProblem(400, message, field)` with the same field keys and wording as the
frontend mock (`mock-server/config.ts`), so the forms show the same errors on either backend.
"""

import math
import re
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import time
from typing import Any

from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem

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
