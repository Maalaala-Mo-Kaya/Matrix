"""Schedule view, prerequisites, generate, validate and terms (flowcharts 18-20, 23)."""

import re
import time as clock
import uuid
from datetime import UTC, datetime, time
from typing import Any, cast

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, insert, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.errors import ApiProblem
from app.engine.capacity import capacity_report
from app.engine.engine import run_engine
from app.engine.types import (
    EXCEPTION_REASONS,
    ScheduleEntryRow,
    ScheduleExceptionRow,
    SchoolData,
)
from app.engine.validator import validate_schedule
from app.models.academic import Block, Course, Subject
from app.models.faculty import Faculty, Room
from app.models.reference import AcademicTerm, Building
from app.models.schedule import ScheduleEntry, ScheduleException
from app.schemas.hub import SetupCheck
from app.schemas.schedule import (
    CapacityDto,
    GenerateOut,
    GenerateSummaryDto,
    PrerequisitesDto,
    ReasonCount,
    ScheduleSlotDto,
    ScheduleViewDto,
    TermScheduleSummaryDto,
    TermSummariesDto,
    ValidateDto,
)
from app.services import hub
from app.services.schedule.snapshot import build_snapshot, load_tables

# Re-Generate keeps this reason's open exceptions (flowchart 19).
KEPT_REASON = "Faculty Departure"
# Entry fields the engine may change on a kept (locked) slot.
MOVABLE = (
    "room_id",
    "faculty_id",
    "day",
    "start_time",
    "end_time",
    "merged_group_id",
    "is_borrowed",
    "standby_room_id",
)


def _hhmm(value: time) -> str:
    return value.strftime("%H:%M")


def new_id() -> str:
    return str(uuid.uuid7())


def iso_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


# The engine (ported 1:1 from the original engine) ids what it creates "se-<uuid>" (entries),
# "ex-<uuid>" (exceptions) and "mg-<uuid>" (merged groups); the DB columns are plain uuids.
_ENGINE_PREFIX = re.compile(r"^(?:se|ex|mg)-")


def to_uuid(value: str) -> uuid.UUID:
    """A snapshot/engine id as a uuid, dropping the engine's "se-"/"ex-"/"mg-" prefix."""
    return uuid.UUID(_ENGINE_PREFIX.sub("", value, count=1))


def uid(value: str | None) -> uuid.UUID | None:
    return to_uuid(value) if value else None


# ---------- view ----------


async def schedule_view(db: AsyncSession) -> ScheduleViewDto:
    term_id = await hub.workspace_term_id(db)
    terms = await hub.load_terms(db)
    term = next((t for t in terms if t.id == term_id), None)
    if term is None:
        return ScheduleViewDto(
            term=None,
            slots=[],
            generated_at=None,
            finalized_at=None,
            open_exceptions=0,
            exceptions_by_reason=[],
        )

    standby = aliased(Room)
    stmt = (
        select(
            ScheduleEntry,
            Subject.code,
            Subject.title,
            Subject.lecture_units,
            Subject.lab_units,
            Block.name,
            Block.year_level,
            Course.code,
            Room.name,
            Building.name,
            Faculty.name,
            standby.name,
        )
        .join(Subject, Subject.id == ScheduleEntry.subject_id)
        .join(Block, Block.id == ScheduleEntry.block_id)
        .join(Course, Course.id == Block.course_id)
        .outerjoin(Room, Room.id == ScheduleEntry.room_id)
        .outerjoin(Building, Building.id == Room.building_id)
        .outerjoin(Faculty, Faculty.id == ScheduleEntry.faculty_id)
        .outerjoin(standby, standby.id == ScheduleEntry.standby_room_id)
        .where(ScheduleEntry.term_id == term.id, ScheduleEntry.archived_at.is_(None))
        .order_by(ScheduleEntry.id)
    )
    rows = (await db.execute(stmt)).all()

    # Names of the blocks sharing a merged class on the same day.
    by_group: dict[tuple[uuid.UUID, str], list[tuple[uuid.UUID, str]]] = {}
    for r in rows:
        entry: ScheduleEntry = r[0]
        if entry.merged_group_id is not None:
            by_group.setdefault((entry.merged_group_id, entry.day), []).append(
                (entry.block_id, r[5])
            )

    slots: list[ScheduleSlotDto] = []
    generated: datetime | None = None
    for r in rows:
        e: ScheduleEntry = r[0]
        if generated is None or e.created_at > generated:
            generated = e.created_at
        merged_with = (
            [n for b, n in by_group[(e.merged_group_id, e.day)] if b != e.block_id]
            if e.merged_group_id is not None
            else []
        )
        units = r[3] if e.session_type == "lecture" else r[4]
        slots.append(
            ScheduleSlotDto(
                id=e.id,
                subject_id=e.subject_id,
                subject_code=r[1],
                subject_title=r[2],
                session_type=cast(Any, e.session_type),
                units=float(units),
                block_id=e.block_id,
                block_name=r[5],
                course_code=r[7],
                year_level=r[6],
                room_id=e.room_id,
                room_name=r[8],
                building_name=r[9],
                faculty_id=e.faculty_id,
                faculty_name=cast(str | None, r[10]) or None,
                day=cast(Any, e.day),
                start=_hhmm(e.start_time),
                end=_hhmm(e.end_time),
                merged_group_id=e.merged_group_id,
                merged_with=merged_with,
                is_borrowed=e.is_borrowed,
                standby_room_name=cast(str | None, r[11]) or None,
                is_locked=e.is_manual_override,
            )
        )

    open_rows = (
        await db.execute(
            select(ScheduleException.reason, func.count())
            .where(
                ScheduleException.term_id == term.id,
                ScheduleException.status == "Open",
                ScheduleException.archived_at.is_(None),
            )
            .group_by(ScheduleException.reason)
        )
    ).all()
    counts = {reason: n for reason, n in open_rows}
    order = [*EXCEPTION_REASONS, *sorted(r for r in counts if r not in EXCEPTION_REASONS)]
    finalized = await db.scalar(select(AcademicTerm.finalized_at).where(AcademicTerm.id == term.id))
    return ScheduleViewDto(
        term=hub.to_term_dto(term),
        slots=slots,
        generated_at=generated,
        finalized_at=finalized,
        open_exceptions=sum(counts.values()),
        exceptions_by_reason=[ReasonCount(reason=r, count=counts[r]) for r in order if r in counts],
    )


# ---------- prerequisites, terms ----------


async def missing_prerequisites(db: AsyncSession) -> list[SetupCheck]:
    """Setup items still missing (empty = ready), from the dashboard checks."""
    return [c for c in (await hub.dashboard_summary(db)).setup if not c.ok]


async def prerequisites(db: AsyncSession) -> PrerequisitesDto:
    return PrerequisitesDto(missing=await missing_prerequisites(db))


async def term_summaries(db: AsyncSession) -> TermSummariesDto:
    """Every live term, newest first, with its schedule status."""
    terms = await hub.load_terms(db)
    slots = {
        tid: (n, last)
        for tid, n, last in (
            await db.execute(
                select(ScheduleEntry.term_id, func.count(), func.max(ScheduleEntry.created_at))
                .where(ScheduleEntry.archived_at.is_(None))
                .group_by(ScheduleEntry.term_id)
            )
        ).all()
    }
    opened = {
        tid: n
        for tid, n in (
            await db.execute(
                select(ScheduleException.term_id, func.count())
                .where(ScheduleException.status == "Open", ScheduleException.archived_at.is_(None))
                .group_by(ScheduleException.term_id)
            )
        ).all()
    }
    finalized = {
        tid: at
        for tid, at in (await db.execute(select(AcademicTerm.id, AcademicTerm.finalized_at))).all()
    }
    return TermSummariesDto(
        terms=[
            TermScheduleSummaryDto(
                term=hub.to_term_dto(t),
                slot_count=slots.get(t.id, (0, None))[0],
                open_exceptions=opened.get(t.id, 0),
                generated_at=slots.get(t.id, (0, None))[1],
                finalized_at=finalized.get(t.id),
            )
            for t in terms
        ]
    )


# ---------- capacity check ----------


async def capacity(db: AsyncSession) -> CapacityDto | None:
    """Teacher units and block hours against the classes of the workspace term (D3.3a).

    Read the way Generate reads it: only the locked slots count, so it is the same question
    Generate is about to ask. None when there is no term.
    """
    term_id = await hub.workspace_term_id(db)
    if term_id is None:
        return None
    snap = await snapshot(db, term_id)
    term = next(t for t in snap["academic_terms"] if t["id"] == str(term_id))
    locked = [s for s in snap["schedule_entries"] if s["is_manual_override"]]
    report = await run_in_threadpool(
        capacity_report, {**snap, "schedule_entries": locked, "schedule_exceptions": []}, term
    )
    return CapacityDto.model_validate(report)


# ---------- validate ----------


async def snapshot(db: AsyncSession, term_id: uuid.UUID) -> SchoolData:
    return cast(SchoolData, build_snapshot(await load_tables(db, term_id), term_id))


async def validate(db: AsyncSession) -> ValidateDto:
    term_id = await hub.workspace_term_id(db)
    if term_id is None:
        return ValidateDto(ok=True, violations=[])
    snap = await snapshot(db, term_id)
    violations = await run_in_threadpool(validate_schedule, snap, str(term_id))
    return ValidateDto(ok=not violations, violations=violations)


# ---------- generate ----------


async def lock_term(db: AsyncSession, term_id: uuid.UUID) -> None:
    """Per-term transaction lock shared by generate and every Problem Reports mutation."""
    await db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext('schedule:' || :t))"), {"t": str(term_id)}
    )


def entry_values(row: ScheduleEntryRow) -> dict[str, Any]:
    return {
        "id": to_uuid(row["id"]),
        "term_id": uuid.UUID(row["term_id"]),
        "subject_id": uuid.UUID(row["subject_id"]),
        "block_id": uuid.UUID(row["block_id"]),
        "room_id": uid(row["room_id"]),
        "faculty_id": uid(row["faculty_id"]),
        "session_type": row["session_type"],
        "day": row["day"],
        "start_time": time.fromisoformat(row["start_time"]),
        "end_time": time.fromisoformat(row["end_time"]),
        "merged_group_id": uid(row["merged_group_id"]),
        "is_borrowed": row["is_borrowed"],
        "standby_room_id": uid(row["standby_room_id"]),
        "is_manual_override": row["is_manual_override"],
        "batch_id": uid(row["batch_id"]),
        "created_at": datetime.fromisoformat(row["created_at"]),
    }


def exception_values(row: ScheduleExceptionRow) -> dict[str, Any]:
    return {
        "id": to_uuid(row["id"]),
        "term_id": uuid.UUID(row["term_id"]),
        "status": row["status"],
        "reason": row["reason"],
        "subject_id": uid(row["subject_id"]),
        "block_id": uid(row["block_id"]),
        "session_type": row.get("session_type"),
        "detail": row.get("detail") or "",
        "entry_id": uid(row.get("entry_id")),
        "created_at": datetime.fromisoformat(row["created_at"]) if "created_at" in row else None,
    }


async def generate(
    db: AsyncSession, term_id: uuid.UUID | None, confirm_overwrite: bool, request_id: str | None
) -> GenerateOut:
    """Generate or Re-Generate the workspace term in the caller's transaction.

    Unlocked slots and the clearable open exceptions are archived, never deleted. Any
    exception propagates and rolls the transaction back, so the old schedule survives.
    """
    if term_id is None:
        raise ApiProblem(409, "Add an academic term first.", code="NO_TERM")
    term_row = next((t for t in await hub.load_terms(db) if t.id == term_id), None)
    if term_row is None:
        raise ApiProblem(409, "Add an academic term first.", code="NO_TERM")
    if term_row.is_archived:
        raise ApiProblem(
            409, "This term is archived and read-only. View it in Archives.", code="TERM_ARCHIVED"
        )

    await lock_term(db, term_id)

    existing = (
        await db.scalar(
            select(func.count())
            .select_from(ScheduleEntry)
            .where(ScheduleEntry.term_id == term_id, ScheduleEntry.archived_at.is_(None))
        )
        or 0
    )
    if existing > 0 and not confirm_overwrite:
        raise ApiProblem(
            409,
            "This term already has a schedule. Confirm the overwrite to re-generate it.",
            code="SCHEDULE_EXISTS",
            slotCount=existing,
        )
    missing = await missing_prerequisites(db)
    if missing:
        raise ApiProblem(
            422,
            "Generation halted: some setup data is missing (E3.1).",
            code="E3.1",
            missing=[m.model_dump(by_alias=True) for m in missing],
        )

    snap = await snapshot(db, term_id)
    term = next(t for t in snap["academic_terms"] if t["id"] == str(term_id))
    old_entries = {s["id"]: s for s in snap["schedule_entries"]}

    def clearable(e: ScheduleExceptionRow) -> bool:
        return e["status"] == "Open" and e["reason"] != KEPT_REASON

    cleared_ids = [uuid.UUID(e["id"]) for e in snap["schedule_exceptions"] if clearable(e)]
    kept_exceptions = [e for e in snap["schedule_exceptions"] if not clearable(e)]
    locked = [s for s in snap["schedule_entries"] if s["is_manual_override"]]
    cleared: SchoolData = {
        **snap,
        "schedule_entries": locked,
        "schedule_exceptions": kept_exceptions,
    }

    started = clock.perf_counter()
    result = await run_in_threadpool(run_engine, cleared, term, new_id, iso_now())
    duration_ms = round((clock.perf_counter() - started) * 1000)

    entries = result["entries"]
    locked_ids = {s["id"] for s in locked}
    archive_entries = [uuid.UUID(i) for i in old_entries if i not in locked_ids]
    moved = [
        entry_values(s)
        for s in entries
        if s["id"] in locked_ids and entry_moved(s, old_entries[s["id"]])
    ]
    added = [entry_values(s) for s in entries if s["id"] not in old_entries]

    now = datetime.now(UTC)
    archived_by = uid(request_id)
    if cleared_ids:
        await db.execute(
            update(ScheduleException)
            .where(ScheduleException.id.in_(cleared_ids))
            .values(archived_at=now, archived_request_id=archived_by)
        )
    if archive_entries:
        await db.execute(
            update(ScheduleEntry)
            .where(ScheduleEntry.id.in_(archive_entries))
            .values(archived_at=now, archived_request_id=archived_by)
        )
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
    await db.execute(
        update(AcademicTerm).where(AcademicTerm.id == term_id).values(finalized_at=None)
    )

    open_after = sum(e["status"] == "Open" for e in kept_exceptions) + len(result["exceptions"])
    return GenerateOut(
        summary=GenerateSummaryDto(
            slot_count=len(entries),
            locked_kept=sum(s["is_manual_override"] for s in entries),
            placed_classes=result["placed_items"],
            new_exceptions=len(result["exceptions"]),
            open_exceptions=open_after,
            duration_ms=duration_ms,
        )
    )


def entry_moved(new: ScheduleEntryRow, old: ScheduleEntryRow) -> bool:
    return any(new[k] != old[k] for k in MOVABLE)  # type: ignore[literal-required]
