import uuid
from datetime import time

from sqlalchemy import Boolean, CheckConstraint, Index, Integer, SmallInteger, Text, Time, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import LIVE, ArchiveMixin, Base, fk, uuid_pk

TRUE = text("true")
FALSE = text("false")
DAYS = "'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'"


class Faculty(ArchiveMixin, Base):
    __tablename__ = "faculties"
    __table_args__ = (
        Index(
            "uq_faculties_department_name",
            "department_id",
            text("lower(name)"),
            unique=True,
            postgresql_where=text("archived_at IS NULL AND department_id IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    department_id: Mapped[uuid.UUID | None] = fk("departments.id", nullable=True)
    employment_type_id: Mapped[uuid.UUID | None] = fk("employment_types.id", nullable=True)
    teaches_all_levels: Mapped[bool] = mapped_column(Boolean, server_default=FALSE)
    can_teach_all: Mapped[bool] = mapped_column(Boolean, server_default=FALSE)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class FacultyLevel(ArchiveMixin, Base):
    """Programs a faculty member teaches (empty when teaches_all_levels)."""

    __tablename__ = "faculty_levels"
    __table_args__ = (
        Index(
            "uq_faculty_levels_pair", "faculty_id", "program_id", unique=True, postgresql_where=LIVE
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    faculty_id: Mapped[uuid.UUID] = fk("faculties.id")
    program_id: Mapped[uuid.UUID] = fk("programs.id")


class FacultySubject(ArchiveMixin, Base):
    """Subjects a faculty member is qualified to teach."""

    __tablename__ = "faculty_subjects"
    __table_args__ = (
        Index(
            "uq_faculty_subjects_pair",
            "faculty_id",
            "subject_id",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    faculty_id: Mapped[uuid.UUID] = fk("faculties.id")
    subject_id: Mapped[uuid.UUID] = fk("subjects.id")


class FacultyTimeWindow(ArchiveMixin, Base):
    """Overlap per day is checked in the service. A replaced set is archived."""

    __tablename__ = "faculty_time_windows"
    __table_args__ = (
        CheckConstraint(f"day IN ({DAYS})", name="day"),
        CheckConstraint("end_time > start_time", name="time_order"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    faculty_id: Mapped[uuid.UUID] = fk("faculties.id")
    day: Mapped[str] = mapped_column(Text)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)


class SubjectTeacherPriority(ArchiveMixin, Base):
    __tablename__ = "subject_teacher_priority"
    __table_args__ = (
        CheckConstraint("rank >= 1", name="rank"),
        Index(
            "uq_subject_teacher_priority_pair",
            "subject_id",
            "faculty_id",
            unique=True,
            postgresql_where=LIVE,
        ),
        Index(
            "uq_subject_teacher_priority_rank",
            "subject_id",
            "rank",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    subject_id: Mapped[uuid.UUID] = fk("subjects.id")
    faculty_id: Mapped[uuid.UUID] = fk("faculties.id")
    rank: Mapped[int] = mapped_column(SmallInteger)


class Room(ArchiveMixin, Base):
    __tablename__ = "rooms"
    __table_args__ = (
        CheckConstraint("capacity BETWEEN 1 AND 2000", name="capacity"),
        Index(
            "uq_rooms_building_name",
            "building_id",
            text("lower(name)"),
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    building_id: Mapped[uuid.UUID] = fk("buildings.id")
    name: Mapped[str] = mapped_column(Text)
    room_type_id: Mapped[uuid.UUID] = fk("room_types.id")
    capacity: Mapped[int] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class RoomPriorityRule(ArchiveMixin, Base):
    """Overlap per room and day is checked in the service."""

    __tablename__ = "room_priority_rules"
    __table_args__ = (
        CheckConstraint(f"day IN ({DAYS})", name="day"),
        CheckConstraint("end_time > start_time", name="time_order"),
        Index("ix_room_priority_rules_room_day", "room_id", "day"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    room_id: Mapped[uuid.UUID] = fk("rooms.id")
    department_id: Mapped[uuid.UUID] = fk("departments.id")
    day: Mapped[str] = mapped_column(Text)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
