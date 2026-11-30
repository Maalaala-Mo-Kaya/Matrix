"""Faculty Departure (flowchart 09): deactivate a teacher and vacate their slots."""

import uuid
from typing import Any

from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.models.faculty import Faculty
from app.models.reference import AcademicTerm
from app.models.schedule import ScheduleEntry, ScheduleException
from app.schemas.tesda import DepartOut
from app.services.schedule import lock_term, new_id

REASON = "Faculty Departure"


async def depart_faculty(db: AsyncSession, raw_id: str, body: dict[str, Any]) -> DepartOut:
    """Option A or B: the teacher goes inactive and every live slot loses its teacher.

    Slots are updated in place (faculty_id set to null) so each exception's `entry_id`
    keeps pointing at the same slot. Option B also tells the client to re-generate.
    """
    option = body.get("option")
    if option not in ("A", "B"):
        raise ApiProblem(400, "Choose Option A or Option B.")
    try:
        key = uuid.UUID(raw_id)
    except ValueError:
        raise ApiProblem(404, "That teacher no longer exists.") from None
    faculty = (
        await db.execute(select(Faculty).where(Faculty.id == key, Faculty.archived_at.is_(None)))
    ).scalar_one_or_none()
    if faculty is None:
        raise ApiProblem(404, "That teacher no longer exists.")

    live_terms = list(
        (
            await db.execute(
                select(AcademicTerm.id)
                .where(AcademicTerm.archived_at.is_(None), AcademicTerm.is_archived.is_(False))
                .order_by(AcademicTerm.id)
            )
        ).scalars()
    )
    for term_id in live_terms:  # fixed order, so two departures cannot deadlock
        await lock_term(db, term_id)

    affected = (
        await db.execute(
            select(ScheduleEntry)
            .where(
                ScheduleEntry.faculty_id == key,
                ScheduleEntry.archived_at.is_(None),
                ScheduleEntry.term_id.in_(live_terms),
            )
            .order_by(ScheduleEntry.id)
        )
    ).scalars()
    slots = [(s.id, s.term_id, s.block_id, s.subject_id, s.session_type) for s in affected]

    faculty.is_active = False
    if slots:
        await db.execute(
            update(ScheduleEntry)
            .where(ScheduleEntry.id.in_([s[0] for s in slots]))
            .values(faculty_id=None)
        )
        await db.execute(
            insert(ScheduleException),
            [
                {
                    "id": uuid.UUID(new_id()),
                    "term_id": term_id,
                    "status": "Open",
                    "reason": REASON,
                    "block_id": block_id,
                    "subject_id": subject_id,
                    "session_type": session_type,
                    "entry_id": entry_id,
                    "detail": f"{faculty.name} left, so this slot has no teacher.",
                }
                for entry_id, term_id, block_id, subject_id, session_type in slots
            ],
        )
    await db.flush()
    return DepartOut(vacated=len(slots), regenerate=option == "B")
