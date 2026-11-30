import uuid
from datetime import datetime, time
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Index,
    Numeric,
    SmallInteger,
    Text,
    Time,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import LIVE, ArchiveMixin, Base, CreatedMixin, fk, uuid_pk

TRUE = text("true")


class SemesterType(ArchiveMixin, Base):
    __tablename__ = "semester_types"
    __table_args__ = (
        CheckConstraint("sort_order BETWEEN 1 AND 99", name="sort_order"),
        CheckConstraint("char_length(code) BETWEEN 1 AND 3", name="code_length"),
        Index("uq_semester_types_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
        Index("uq_semester_types_code", "code", unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    code: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(SmallInteger)
    aliases: Mapped[str] = mapped_column(Text, server_default=text("''"))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class AcademicTerm(ArchiveMixin, CreatedMixin, Base):
    __tablename__ = "academic_terms"
    __table_args__ = (
        CheckConstraint(r"academic_year ~ '^\d{4}-\d{4}$'", name="academic_year"),
        Index(
            "uq_academic_terms_year_semester",
            "academic_year",
            "semester_type_id",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    academic_year: Mapped[str] = mapped_column(Text)
    semester_type_id: Mapped[uuid.UUID] = fk("semester_types.id")
    is_archived: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    finalized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Program(ArchiveMixin, Base):
    __tablename__ = "programs"
    __table_args__ = (
        CheckConstraint("min_year >= 1 AND min_year <= max_year AND max_year <= 20", name="years"),
        Index("uq_programs_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    min_year: Mapped[int] = mapped_column(SmallInteger)
    max_year: Mapped[int] = mapped_column(SmallInteger)


class Department(ArchiveMixin, Base):
    __tablename__ = "departments"
    __table_args__ = (
        Index("uq_departments_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class Building(ArchiveMixin, Base):
    __tablename__ = "buildings"
    __table_args__ = (
        Index("uq_buildings_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)


class RoomType(ArchiveMixin, Base):
    __tablename__ = "room_types"
    __table_args__ = (
        Index("uq_room_types_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)


class TimeShift(ArchiveMixin, Base):
    __tablename__ = "time_shifts"
    __table_args__ = (
        CheckConstraint("end_time > start_time", name="time_order"),
        Index("uq_time_shifts_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)


class EmploymentType(ArchiveMixin, Base):
    __tablename__ = "employment_types"
    __table_args__ = (
        CheckConstraint(
            "min_units >= 0 AND min_units <= max_units AND max_units <= 99", name="units"
        ),
        Index("uq_employment_types_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    min_units: Mapped[int] = mapped_column(SmallInteger)
    max_units: Mapped[int] = mapped_column(SmallInteger)


class UnitRule(ArchiveMixin, Base):
    __tablename__ = "unit_rules"
    __table_args__ = (
        CheckConstraint("unit_type IN ('lecture', 'lab')", name="unit_type"),
        CheckConstraint("hours_per_unit > 0 AND hours_per_unit <= 10", name="hours_per_unit"),
    )

    unit_type: Mapped[str] = mapped_column(Text, primary_key=True)
    hours_per_unit: Mapped[Decimal] = mapped_column(Numeric(4, 2))
