"""Deleting a building removes its rooms; the slots in those rooms become Problem Reports items.

The user confirmed the delete by typing the name, so the effects are not blocked: every live slot
in a removed room loses its room (updated in place, so each exception's `entry_id` keeps pointing
at the same slot) and gets an Open "No Room Available" problem to resolve. Archived terms stay as
they were. Rows are never deleted (ADR-M07): rooms and their priority rules are archived with the
building's `archived_request_id`, so restoring the building can bring the same group back.
"""

import uuid

from sqlalchemy import insert, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import utcnow
from app.models.faculty import Room, RoomPriorityRule
from app.models.reference import AcademicTerm, Building
from app.models.schedule import ScheduleEntry, ScheduleException
from app.services.schedule.service import lock_term, new_id

REASON = "No Room Available"


async def remove_building_rooms(
    db: AsyncSession, building: Building, request_id: uuid.UUID
) -> None:
    """Archive the building's rooms and priority rules; vacate their slots into problems."""
    rooms = list(
        (
            await db.execute(
                select(Room).where(Room.building_id == building.id, Room.archived_at.is_(None))
            )
        ).scalars()
    )
    if not rooms:
        return
    room_ids = [r.id for r in rooms]
    names = {r.id: r.name for r in rooms}

    live_terms = list(
        (
            await db.execute(
                select(AcademicTerm.id)
                .where(AcademicTerm.archived_at.is_(None), AcademicTerm.is_archived.is_(False))
                .order_by(AcademicTerm.id)
            )
        ).scalars()
    )
    for term_id in live_terms:  # fixed order, so two removals cannot deadlock
        await lock_term(db, term_id)

    slots = (
        await db.execute(
            select(ScheduleEntry)
            .where(
                ScheduleEntry.archived_at.is_(None),
                ScheduleEntry.term_id.in_(live_terms),
                or_(
                    ScheduleEntry.room_id.in_(room_ids),
                    ScheduleEntry.standby_room_id.in_(room_ids),
                ),
            )
            .order_by(ScheduleEntry.id)
        )
    ).scalars()
    problems: list[dict[str, object]] = []
    touched_terms: set[uuid.UUID] = set()
    for slot in slots:
        held = (slot.room_id, slot.standby_room_id)
        lost = [names[i] for i in held if i is not None and i in names]
        if slot.room_id is not None and slot.room_id in names:
            slot.room_id = None
        if slot.standby_room_id is not None and slot.standby_room_id in names:
            slot.standby_room_id = None
            slot.is_borrowed = False
        touched_terms.add(slot.term_id)
        problems.append(
            {
                "id": uuid.UUID(new_id()),
                "term_id": slot.term_id,
                "status": "Open",
                "reason": REASON,
                "block_id": slot.block_id,
                "subject_id": slot.subject_id,
                "session_type": slot.session_type,
                "entry_id": slot.id,
                "detail": f"{lost[0]} was removed with {building.name}; this slot has no room.",
            }
        )
    await db.flush()
    if problems:
        await db.execute(insert(ScheduleException), problems)
        # The schedule changed, so a finalized term is no longer final.
        await db.execute(
            update(AcademicTerm).where(AcademicTerm.id.in_(touched_terms)).values(finalized_at=None)
        )

    now = utcnow()
    await db.execute(
        update(RoomPriorityRule)
        .where(RoomPriorityRule.room_id.in_(room_ids), RoomPriorityRule.archived_at.is_(None))
        .values(archived_at=now, archived_request_id=request_id)
    )
    await db.execute(
        update(Room)
        .where(Room.id.in_(room_ids))
        .values(archived_at=now, archived_request_id=request_id)
    )
    await db.flush()


async def restore_building_rooms(
    db: AsyncSession, building: Building, request_id: uuid.UUID
) -> None:
    """Bring back the rooms (and their priority rules) archived together with the building.

    A room whose name is now used by a live room of the same building stays archived. Slots that
    lost their room stay open in Problem Reports; they are not moved back.
    """
    rooms = list(
        (
            await db.execute(
                select(Room).where(
                    Room.building_id == building.id, Room.archived_request_id == request_id
                )
            )
        ).scalars()
    )
    taken = {
        n.lower()
        for n in (
            await db.execute(
                select(Room.name).where(Room.building_id == building.id, Room.archived_at.is_(None))
            )
        ).scalars()
    }
    back: list[uuid.UUID] = []
    for room in rooms:
        if room.archived_at is None or room.name.lower() in taken:
            continue
        taken.add(room.name.lower())
        back.append(room.id)
    if not back:
        return
    await db.execute(
        update(Room).where(Room.id.in_(back)).values(archived_at=None, archived_request_id=None)
    )
    await db.execute(
        update(RoomPriorityRule)
        .where(
            RoomPriorityRule.room_id.in_(back), RoomPriorityRule.archived_request_id == request_id
        )
        .values(archived_at=None, archived_request_id=None)
    )
    await db.flush()
