"""TESDA Placement (flowchart 21): place one batch's classes around the existing schedule.

Runs inside the caller's transaction, right after the config write that triggered it.
Slots and exceptions it replaces are archived, never deleted.
"""

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.engine.engine import run_engine
from app.engine.types import SchoolData
from app.models.academic import Block, TesdaBatch
from app.models.reference import AcademicTerm
from app.models.schedule import ScheduleEntry, ScheduleException
from app.schemas.tesda import PlacementSummary
from app.services.schedule import (
    MOVABLE,
    entry_moved,
    entry_values,
    exception_values,
    iso_now,
    lock_term,
    new_id,
    snapshot,
)

# Reasons a placement logs and clears again on a re-placement (not Faculty Departure).
PLACEMENT_REASONS = frozenset(
    {
        "No Room Available",
        "No Qualified Teacher Available",
        "Schedule Clash",
        "No Curriculum",
        "Subject Not Offered",
    }
)


def _summary(status: str, batch_id: uuid.UUID, cleared: int = 0) -> PlacementSummary:
    return PlacementSummary.model_validate(
        {"status": status, "batchId": str(batch_id), "clearedSlots": cleared}
    )


async def batches_for_block(db: AsyncSession, block_id: uuid.UUID) -> list[uuid.UUID]:
    """The batches of a block's course and year level in live terms of its semester."""
    block = await db.get(Block, block_id)
    if block is None:
        return []
    stmt = (
        select(TesdaBatch.id)
        .join(AcademicTerm, AcademicTerm.id == TesdaBatch.term_id)
        .where(
            TesdaBatch.archived_at.is_(None),
            TesdaBatch.course_id == block.course_id,
            TesdaBatch.year_level == block.year_level,
            AcademicTerm.archived_at.is_(None),
            AcademicTerm.is_archived.is_(False),
            AcademicTerm.semester_type_id == block.semester_type_id,
        )
        .order_by(TesdaBatch.id)
    )
    return list((await db.execute(stmt)).scalars())


async def place_batch(
    db: AsyncSession, batch_id: uuid.UUID, request_id: uuid.UUID
) -> PlacementSummary:
    batch = (
        await db.execute(
            select(TesdaBatch).where(TesdaBatch.id == batch_id, TesdaBatch.archived_at.is_(None))
        )
    ).scalar_one_or_none()
    if batch is None:
        return _summary("released", batch_id)
    term_row = (
        await db.execute(
            select(AcademicTerm).where(
                AcademicTerm.id == batch.term_id, AcademicTerm.archived_at.is_(None)
            )
        )
    ).scalar_one_or_none()
    if term_row is None:
        return _summary("released", batch_id)
    if term_row.is_archived:
        return _summary("archived", batch_id)

    term_id = term_row.id
    await lock_term(db, term_id)
    snap = await snapshot(db, term_id)
    term = next(t for t in snap["academic_terms"] if t["id"] == str(term_id))
    block_ids = {
        b["id"]
        for b in snap["blocks"]
        if b["is_active"]
        and b["course_id"] == str(batch.course_id)
        and b["year_level"] == batch.year_level
        and b["semester_type_id"] == term["semester_type_id"]
    }

    cleared_entries = [
        s["id"]
        for s in snap["schedule_entries"]
        if s["term_id"] == str(term_id)
        and not s["is_manual_override"]
        and (s["batch_id"] == str(batch_id) or s["block_id"] in block_ids)
    ]
    cleared_exceptions = [
        e["id"]
        for e in snap["schedule_exceptions"]
        if e["term_id"] == str(term_id)
        and e["status"] == "Open"
        and e["block_id"] in block_ids
        and e["reason"] in PLACEMENT_REASONS
    ]
    gone_entries, gone_exceptions = set(cleared_entries), set(cleared_exceptions)
    cleared: SchoolData = {
        **snap,
        "schedule_entries": [s for s in snap["schedule_entries"] if s["id"] not in gone_entries],
        "schedule_exceptions": [
            e for e in snap["schedule_exceptions"] if e["id"] not in gone_exceptions
        ],
    }
    count = len(cleared_entries)

    async def archive() -> None:
        now = datetime.now(UTC)
        if cleared_entries:
            await db.execute(
                update(ScheduleEntry)
                .where(ScheduleEntry.id.in_([uuid.UUID(i) for i in cleared_entries]))
                .values(archived_at=now, archived_request_id=request_id)
            )
        if cleared_exceptions:
            await db.execute(
                update(ScheduleException)
                .where(ScheduleException.id.in_([uuid.UUID(i) for i in cleared_exceptions]))
                .values(archived_at=now, archived_request_id=request_id)
            )
        await db.execute(
            update(AcademicTerm).where(AcademicTerm.id == term_id).values(finalized_at=None)
        )

    async def stop(status: str) -> PlacementSummary:
        """Nothing to place: only the clearing, when there was something to clear."""
        if count == 0:
            return _summary(status, batch_id)
        await archive()
        return _summary(status, batch_id, count)

    # Pending dates hold no rooms: release the batch's automated slots.
    if batch.start_date is None or batch.end_date is None:
        return await stop("released")
    # TESDA is placed after the regular schedule exists; before that, Generate places it.
    if not any(s["term_id"] == str(term_id) for s in cleared["schedule_entries"]):
        return await stop("waiting")
    if not block_ids:
        return await stop("placed")

    result = await run_in_threadpool(
        run_engine, cleared, term, new_id, iso_now(), only_block_ids=block_ids
    )
    old = {s["id"]: s for s in cleared["schedule_entries"]}
    known = {s["id"] for s in snap["schedule_entries"]}
    moved = [
        entry_values(s)
        for s in result["entries"]
        if s["id"] in old and entry_moved(s, old[s["id"]])
    ]
    added = [entry_values(s) for s in result["entries"] if s["id"] not in known]

    await archive()
    for values in moved:
        await db.execute(
            update(ScheduleEntry)
            .where(ScheduleEntry.id == values["id"])
            .values({k: values[k] for k in MOVABLE})
        )
    if added:
        await db.execute(insert(ScheduleEntry), added)
    if result["exceptions"]:
        await db.execute(
            insert(ScheduleException), [exception_values(e) for e in result["exceptions"]]
        )
    return PlacementSummary.model_validate(
        {
            "status": "placed",
            "batchId": str(batch_id),
            "placedClasses": result["placed_items"],
            "movedSlots": result["moved_slots"],
            "problems": len(result["exceptions"]),
            "clearedSlots": count,
        }
    )


async def with_placement(
    db: AsyncSession, resource: str, body: dict[str, Any], request_id: uuid.UUID
) -> dict[str, Any]:
    """Add `placement[]` to a tesda-batches or blocks save response (the mock's withPlacement)."""
    if resource not in ("tesda-batches", "blocks"):
        return body
    saved = body["rows"] if isinstance(body.get("rows"), list) else [body.get("row")]
    ids = [
        uuid.UUID(r["id"]) for r in saved if isinstance(r, dict) and isinstance(r.get("id"), str)
    ]
    batch_ids: list[uuid.UUID] = []
    if resource == "tesda-batches":
        batch_ids = ids
    else:
        for block_id in ids:
            batch_ids += [b for b in await batches_for_block(db, block_id) if b not in batch_ids]
    if not batch_ids:
        return body
    placement = [await place_batch(db, b, request_id) for b in batch_ids]
    return {**body, "placement": [p.model_dump(by_alias=True) for p in placement]}
