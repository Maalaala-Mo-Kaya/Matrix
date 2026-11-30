import uuid
from datetime import datetime, time

from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, Text, Time, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import ArchiveMixin, Base, CreatedMixin, fk, uuid_pk

DAYS = "'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'"
EXCEPTION_REASONS = (
    "No Room Available",
    "No Qualified Teacher Available",
    "Schedule Clash",
    "No Curriculum",
    "Subject Not Offered",
    "Faculty Departure",
)
_REASONS_SQL = ", ".join(f"'{r}'" for r in EXCEPTION_REASONS)


class ScheduleEntry(ArchiveMixin, CreatedMixin, Base):
    """No exclusion constraint: Confirm Override deliberately allows clashes."""

    __tablename__ = "schedule_entries"
    __table_args__ = (
        CheckConstraint("session_type IN ('lecture', 'lab')", name="session_type"),
        CheckConstraint(f"day IN ({DAYS})", name="day"),
        CheckConstraint("end_time > start_time", name="time_order"),
        CheckConstraint("is_borrowed = (standby_room_id IS NOT NULL)", name="borrowed_has_standby"),
        Index("ix_schedule_entries_term_faculty", "term_id", "faculty_id"),
        Index("ix_schedule_entries_term_room", "term_id", "room_id"),
        Index("ix_schedule_entries_merged_group_id", "merged_group_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    term_id: Mapped[uuid.UUID] = fk("academic_terms.id")
    subject_id: Mapped[uuid.UUID] = fk("subjects.id")
    block_id: Mapped[uuid.UUID] = fk("blocks.id")
    room_id: Mapped[uuid.UUID | None] = fk("rooms.id", nullable=True)
    faculty_id: Mapped[uuid.UUID | None] = fk("faculties.id", nullable=True)
    session_type: Mapped[str] = mapped_column(Text)
    day: Mapped[str] = mapped_column(Text)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    merged_group_id: Mapped[uuid.UUID | None] = mapped_column()  # no FK: a group is not a table
    is_borrowed: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    standby_room_id: Mapped[uuid.UUID | None] = fk("rooms.id", nullable=True)
    is_manual_override: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    batch_id: Mapped[uuid.UUID | None] = fk("tesda_batches.id", nullable=True)


class ScheduleException(ArchiveMixin, CreatedMixin, Base):
    __tablename__ = "schedule_exceptions"
    __table_args__ = (
        CheckConstraint("status IN ('Open', 'Resolved')", name="status"),
        CheckConstraint(f"reason IN ({_REASONS_SQL})", name="reason"),
        CheckConstraint(
            "session_type IS NULL OR session_type IN ('lecture', 'lab')", name="session_type"
        ),
        CheckConstraint("(status = 'Resolved') = (resolved_at IS NOT NULL)", name="resolved_at"),
        Index("ix_schedule_exceptions_term_status", "term_id", "status"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    term_id: Mapped[uuid.UUID] = fk("academic_terms.id")
    status: Mapped[str] = mapped_column(Text, server_default=text("'Open'"))
    reason: Mapped[str] = mapped_column(Text)
    subject_id: Mapped[uuid.UUID | None] = fk("subjects.id", nullable=True)
    block_id: Mapped[uuid.UUID | None] = fk("blocks.id", nullable=True)
    session_type: Mapped[str | None] = mapped_column(Text)
    detail: Mapped[str] = mapped_column(Text, server_default=text("''"))
    entry_id: Mapped[uuid.UUID | None] = fk("schedule_entries.id", nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
