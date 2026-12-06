"""Generic list / create / update / archive / activate / usage over the `RESOURCES` table.

Rows are never deleted (ADR-M07): DELETE sets `archived_at` and `archived_request_id`.
Every read ignores archived rows.
"""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.core.security import utcnow
from app.services.config.base import NOT_FOUND, Body, ResourceDef
from app.services.config.defs import RESOURCES
from app.services.config.restore import find_dormant
from app.services.tesda.batches import with_placement


def resource_def(name: str) -> ResourceDef:
    found = RESOURCES.get(name)
    if found is None:
        raise ApiProblem(404, f'No configuration resource "{name}".')
    return found


def parse_id(raw: str) -> uuid.UUID:
    try:
        return uuid.UUID(raw)
    except ValueError:
        raise ApiProblem(404, NOT_FOUND) from None


async def _load(db: AsyncSession, d: ResourceDef, raw_id: str) -> Any:
    key = parse_id(raw_id)
    stmt = select(d.model).where(d.model.id == key, d.model.archived_at.is_(None))
    row = (await db.execute(stmt)).scalar_one_or_none()
    if row is None:
        raise ApiProblem(404, NOT_FOUND)
    return row


async def _flush(db: AsyncSession, d: ResourceDef) -> None:
    """Flush, turning a unique-index race into the same field message as the pre-check."""
    try:
        await db.flush()
    except IntegrityError as exc:
        detail = str(exc.orig)
        for index, (field_key, message) in d.conflicts.items():
            if index in detail:
                raise ApiProblem(400, message, field_key) from exc
        raise


async def _usage(db: AsyncSession, d: ResourceDef, rid: uuid.UUID) -> dict[str, int]:
    parts = d.usage(rid)
    if not parts:
        return {}
    stmt = select(*[q.scalar_subquery().label(f"c{i}") for i, (_, q) in enumerate(parts)])
    counts = (await db.execute(stmt)).one()
    return {label: int(counts[i]) for i, (label, _) in enumerate(parts)}


def _describe(usage: dict[str, int]) -> str:
    return ", ".join(f"{n} {label}" for label, n in usage.items() if n > 0)


async def present(db: AsyncSession, d: ResourceDef, rows: list[Any]) -> list[dict[str, Any]]:
    """Serialize rows, adding link-table arrays with one query per link table."""
    extra = await d.extras(db, rows) if d.extras and rows else {}
    return [d.serialize(r) | extra.get(r.id, {}) for r in rows]


async def list_rows(db: AsyncSession, name: str) -> dict[str, Any]:
    d = resource_def(name)
    stmt = select(d.model).where(d.model.archived_at.is_(None)).order_by(*d.order, d.model.id)
    return {"rows": await present(db, d, list((await db.execute(stmt)).scalars()))}


async def create_row(db: AsyncSession, name: str, body: Body, request_id: str) -> dict[str, Any]:
    d = resource_def(name)
    if d.guard and (refused := await d.guard(db, None)):
        raise ApiProblem(409, refused)
    dormant = await find_dormant(db, name, d.model, body)
    if dormant is not None:
        return await _restore_row(db, name, d, dormant, body, request_id)
    values = await d.build(db, body, None)
    links = values.pop("_links", None)
    row = d.model(**values)
    db.add(row)
    await _flush(db, d)
    await db.refresh(row)  # pick up server defaults before serializing
    if d.after_save:
        await d.after_save(db, row, links, uuid.UUID(request_id))
    body_out = {"row": (await present(db, d, [row]))[0]}
    return await with_placement(db, name, body_out, uuid.UUID(request_id))


async def _restore_row(
    db: AsyncSession, name: str, d: ResourceDef, row: Any, body: Body, request_id: str
) -> dict[str, Any]:
    """Create of an item that exists as inactive or deleted: bring the old row back."""
    was_inactive = getattr(row, "is_active", True) is False
    archived_with = row.archived_request_id
    if d.active_check and (row.archived_at is not None or was_inactive):
        await d.active_check(db, row, True)
    # Validates the body like an edit; `row` is excluded from the clash checks.
    values = await d.build(db, body, row)
    links = values.pop("_links", None)
    row.archived_at = None
    row.archived_request_id = None
    if hasattr(row, "is_active"):
        row.is_active = True
    for key, value in values.items():
        setattr(row, key, value)
    await _flush(db, d)
    if d.after_save:
        await d.after_save(db, row, links, uuid.UUID(request_id))
    if d.on_restore and archived_with is not None:
        await d.on_restore(db, row, archived_with)
    body_out = {"row": (await present(db, d, [row]))[0], "restored": True}
    return await with_placement(db, name, body_out, uuid.UUID(request_id))


async def update_row(
    db: AsyncSession, name: str, raw_id: str, body: Body, request_id: str
) -> dict[str, Any]:
    d = resource_def(name)
    row = await _load(db, d, raw_id)
    if d.guard and (refused := await d.guard(db, row)):
        raise ApiProblem(409, refused)
    values = await d.build(db, body, row)
    links = values.pop("_links", None)
    for key, value in values.items():
        setattr(row, key, value)
    await _flush(db, d)
    if d.after_save:
        await d.after_save(db, row, links, uuid.UUID(request_id))
    body_out = {"row": (await present(db, d, [row]))[0]}
    return await with_placement(db, name, body_out, uuid.UUID(request_id))


async def archive_row(db: AsyncSession, name: str, raw_id: str, request_id: str) -> None:
    d = resource_def(name)
    row = await _load(db, d, raw_id)
    if not d.deletable:
        raise ApiProblem(409, "This record is never deleted. Deactivate it instead.")
    if d.guard and (refused := await d.guard(db, row)):
        raise ApiProblem(409, refused)
    used = "" if d.cascades else _describe(await _usage(db, d, row.id))
    if used:
        hint = " Use Deactivate instead." if d.deactivatable else ""
        raise ApiProblem(409, f"Cannot delete: it is used by {used}.{hint}")
    row.archived_at = utcnow()
    row.archived_request_id = uuid.UUID(request_id)
    await db.flush()
    if d.on_archive:
        await d.on_archive(db, row, row.archived_request_id)


async def set_active(
    db: AsyncSession, name: str, raw_id: str, active: bool, request_id: str
) -> dict[str, Any]:
    d = resource_def(name)
    if not d.deactivatable:
        raise ApiProblem(409, "This record cannot be deactivated.")
    row = await _load(db, d, raw_id)
    if d.active_check:
        await d.active_check(db, row, active)
    row.is_active = active
    await db.flush()
    body_out = {"row": (await present(db, d, [row]))[0]}
    return await with_placement(db, name, body_out, uuid.UUID(request_id))


async def usage_of(db: AsyncSession, name: str, raw_id: str) -> dict[str, Any]:
    d = resource_def(name)
    row = await _load(db, d, raw_id)
    return {"usage": await _usage(db, d, row.id)}
