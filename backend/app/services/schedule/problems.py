"""Problem Reports: view, resolve options, assign, Auto-Fill and Finalize (flowchart 22).

Behaviour follows the original Problem Reports rules. Every mutation runs in the caller's
transaction under the per-term advisory lock and never deletes: a moved slot is archived and
re-inserted locked, a resolved exception gets status Resolved + resolved_at.
"""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.engine.types import SchoolData
from app.models.reference import AcademicTerm
from app.models.schedule import ScheduleEntry, ScheduleException
from app.schemas.problems import (
    AssignIn,
    AssignOut,
    AutoFillOut,
    FinalizeOut,
    ProblemsViewDto,
    ResolveOptionsDto,
)
from app.services import hub
from app.services.schedule import problem_logic
from app.services.schedule.service import (
    entry_values,
    iso_now,
    lock_term,
    new_id,
    snapshot,
    to_uuid,
    uid,
)

NO_TERM = "Add an academic term first."
ARCHIVED = "This term is archived and read-only."


async def _run[T](fn: Callable[..., T], *args: Any) -> T:
    """Run pure logic off the event loop; a business rejection becomes an ApiProblem."""
    try:
        return await run_in_threadpool(fn, *args)
    except problem_logic.Rejected as r:
        raise ApiProblem(r.status, r.message, r.field, **r.extra) from None


async def _term_id(db: AsyncSession) -> uuid.UUID:
    term_id = await hub.workspace_term_id(db)
    if term_id is None:
        raise ApiProblem(409, NO_TERM)
    return term_id


async def _open_term(db: AsyncSession) -> uuid.UUID:
    """Workspace term for a mutation: must exist and be editable; takes the term lock."""
    term_id = await _term_id(db)
    term = next((t for t in await hub.load_terms(db) if t.id == term_id), None)
    if term is None:
        raise ApiProblem(409, NO_TERM)
    if term.is_archived:
        raise ApiProblem(409, ARCHIVED, code="TERM_ARCHIVED")
    await lock_term(db, term_id)
    return term_id


# ---------- view and options ----------


async def view(db: AsyncSession) -> ProblemsViewDto:
    term_id = await hub.workspace_term_id(db)
    term = next((t for t in await hub.load_terms(db) if t.id == term_id), None)
    if term_id is None or term is None:
        return ProblemsViewDto(
            term=None, has_schedule=False, finalized_at=None, items=[], unassigned_slots=0
        )
    snap = await snapshot(db, term_id)
    data = await _run(problem_logic.problems_view, snap, str(term_id))
    finalized = await db.scalar(select(AcademicTerm.finalized_at).where(AcademicTerm.id == term_id))
    return ProblemsViewDto.model_validate(
        {**data, "term": hub.to_term_dto(term), "finalized_at": finalized}
    )


async def options(db: AsyncSession, kind: str, target_id: str) -> ResolveOptionsDto:
    term_id = await _term_id(db)
    snap = await snapshot(db, term_id)
    data = await _run(problem_logic.resolve_options, snap, str(term_id), kind, target_id)
    return ResolveOptionsDto.model_validate(data)


# ---------- writes ----------


async def _resolve_exceptions(db: AsyncSession, ids: list[str], now: datetime) -> None:
    if ids:
        await db.execute(
            update(ScheduleException)
            .where(
                ScheduleException.id.in_([to_uuid(i) for i in ids]),
                ScheduleException.status == "Open",
            )
            .values(status="Resolved", resolved_at=now)
        )


async def _clear_finalized(db: AsyncSession, term_id: uuid.UUID) -> None:
    await db.execute(
        update(AcademicTerm).where(AcademicTerm.id == term_id).values(finalized_at=None)
    )


async def assign(db: AsyncSession, body: AssignIn, request_id: str | None) -> AssignOut:
    term_id = await _open_term(db)
    snap: SchoolData = await snapshot(db, term_id)
    now = datetime.now(UTC)
    plan = await _run(
        problem_logic.plan_assign,
        snap,
        str(term_id),
        body.model_dump(),
        new_id,
        iso_now(),
    )
    if plan.archive_ids:
        await db.execute(
            update(ScheduleEntry)
            .where(ScheduleEntry.id.in_([to_uuid(i) for i in plan.archive_ids]))
            .values(archived_at=now, archived_request_id=uid(request_id))
        )
    if plan.group_id and plan.group_rows:
        await db.execute(
            update(ScheduleEntry)
            .where(ScheduleEntry.id.in_([to_uuid(i) for i in plan.group_rows]))
            .values(merged_group_id=to_uuid(plan.group_id))
        )
    if plan.new_rows:
        await db.execute(insert(ScheduleEntry), [entry_values(r) for r in plan.new_rows])
    await _resolve_exceptions(db, plan.exception_ids, now)
    await _clear_finalized(db, term_id)
    return AssignOut(overridden=plan.overridden, resolved=len(plan.exception_ids))


async def auto_fill(db: AsyncSession) -> AutoFillOut:
    term_id = await _open_term(db)
    snap = await snapshot(db, term_id)
    plan = await _run(problem_logic.plan_auto_fill, snap, str(term_id))
    filled = plan.assignments
    if filled:
        # Vacated rows get their teacher in place (null -> teacher); the lock flag stays as it was.
        by_teacher: dict[str, list[uuid.UUID]] = {}
        for entry_id, faculty_id in filled.items():
            by_teacher.setdefault(faculty_id, []).append(to_uuid(entry_id))
        for faculty_id, ids in by_teacher.items():
            await db.execute(
                update(ScheduleEntry)
                .where(ScheduleEntry.id.in_(ids))
                .values(faculty_id=to_uuid(faculty_id))
            )
        await db.execute(
            update(ScheduleException)
            .where(
                ScheduleException.term_id == term_id,
                ScheduleException.status == "Open",
                ScheduleException.archived_at.is_(None),
                ScheduleException.entry_id.in_([to_uuid(i) for i in filled]),
            )
            .values(status="Resolved", resolved_at=datetime.now(UTC))
        )
        await _clear_finalized(db, term_id)
    return AutoFillOut(
        filled_slots=len(filled),
        filled_classes=plan.filled_classes,
        still_open=plan.vacated - len(filled),
    )


async def finalize(db: AsyncSession, confirm_open: bool) -> FinalizeOut:
    term_id = await _open_term(db)
    slots = await db.scalar(
        select(func.count())
        .select_from(ScheduleEntry)
        .where(ScheduleEntry.term_id == term_id, ScheduleEntry.archived_at.is_(None))
    )
    if not slots:
        raise ApiProblem(409, "Generate a schedule before finalizing it.")
    open_count = (
        await db.scalar(
            select(func.count())
            .select_from(ScheduleException)
            .where(
                ScheduleException.term_id == term_id,
                ScheduleException.status == "Open",
                ScheduleException.archived_at.is_(None),
            )
        )
        or 0
    )
    if open_count > 0 and not confirm_open:
        raise ApiProblem(
            409,
            f"{open_count} problems are still open. Finalize anyway?",
            code="OPEN_PROBLEMS",
            open=open_count,
        )
    stamp = datetime.now(UTC)
    await db.execute(
        update(AcademicTerm).where(AcademicTerm.id == term_id).values(finalized_at=stamp)
    )
    return FinalizeOut(finalized_at=stamp, open=open_count)
