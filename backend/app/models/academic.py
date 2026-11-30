import uuid
from datetime import date, time

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    Index,
    Integer,
    SmallInteger,
    Text,
    Time,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import LIVE, ArchiveMixin, Base, fk, uuid_pk

TRUE = text("true")
FALSE = text("false")


class Course(ArchiveMixin, Base):
    __tablename__ = "courses"
    __table_args__ = (
        CheckConstraint(r"code ~ '^[A-Z][A-Z0-9-]*$'", name="code_format"),
        Index("uq_courses_code", "code", unique=True, postgresql_where=LIVE),
        Index(
            "uq_courses_department_name",
            "department_id",
            text("lower(name)"),
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    code: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    department_id: Mapped[uuid.UUID] = fk("departments.id")
    program_id: Mapped[uuid.UUID] = fk("programs.id")
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class Block(ArchiveMixin, Base):
    __tablename__ = "blocks"
    __table_args__ = (
        CheckConstraint("year_level BETWEEN 1 AND 20", name="year_level"),
        CheckConstraint(r"letter ~ '^[A-Z]{1,2}$'", name="letter"),
        CheckConstraint("headcount IS NULL OR headcount BETWEEN 1 AND 1000", name="headcount"),
        CheckConstraint(
            "(custom_start IS NULL) = (custom_end IS NULL)", name="custom_both_or_none"
        ),
        CheckConstraint("custom_end > custom_start", name="custom_time_order"),
        CheckConstraint(
            "NOT (time_shift_id IS NOT NULL AND custom_start IS NOT NULL)", name="shift_xor_custom"
        ),
        Index(
            "uq_blocks_course_year_semester_letter",
            "course_id",
            "year_level",
            "semester_type_id",
            "letter",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    course_id: Mapped[uuid.UUID] = fk("courses.id")
    year_level: Mapped[int] = mapped_column(SmallInteger)
    semester_type_id: Mapped[uuid.UUID] = fk("semester_types.id")
    letter: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    headcount: Mapped[int | None] = mapped_column(Integer)
    merge_eligible: Mapped[bool] = mapped_column(Boolean, server_default=FALSE)
    time_shift_id: Mapped[uuid.UUID | None] = fk("time_shifts.id", nullable=True)
    custom_start: Mapped[time | None] = mapped_column(Time)
    custom_end: Mapped[time | None] = mapped_column(Time)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class Subject(ArchiveMixin, Base):
    __tablename__ = "subjects"
    __table_args__ = (
        CheckConstraint("lecture_units BETWEEN 0 AND 30", name="lecture_units"),
        CheckConstraint("lab_units BETWEEN 0 AND 30", name="lab_units"),
        CheckConstraint("NOT (lecture_units = 0 AND lab_units = 0)", name="units_not_both_zero"),
        CheckConstraint(
            "lecture_sessions IS NULL OR lecture_sessions BETWEEN 1 AND 6", name="lecture_sessions"
        ),
        CheckConstraint(
            "lab_sessions IS NULL OR lab_sessions BETWEEN 1 AND 6", name="lab_sessions"
        ),
        Index(
            "uq_subjects_code",
            text("upper(replace(code, ' ', ''))"),
            unique=True,
            postgresql_where=LIVE,
        ),
        Index("uq_subjects_title", text("lower(title)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    code: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    lecture_units: Mapped[int] = mapped_column(SmallInteger)
    lab_units: Mapped[int] = mapped_column(SmallInteger)
    all_semesters: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)
    lecture_room_type_id: Mapped[uuid.UUID | None] = fk("room_types.id", nullable=True)
    lab_room_type_id: Mapped[uuid.UUID | None] = fk("room_types.id", nullable=True)
    lecture_sessions: Mapped[int | None] = mapped_column(SmallInteger)
    lab_sessions: Mapped[int | None] = mapped_column(SmallInteger)
    department_id: Mapped[uuid.UUID | None] = fk("departments.id", nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=TRUE)


class SubjectSemester(ArchiveMixin, Base):
    """Which semester types a subject is offered in (empty when all_semesters)."""

    __tablename__ = "subject_semesters"
    __table_args__ = (
        Index(
            "uq_subject_semesters_pair",
            "subject_id",
            "semester_type_id",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    subject_id: Mapped[uuid.UUID] = fk("subjects.id")
    semester_type_id: Mapped[uuid.UUID] = fk("semester_types.id")


class CurriculumVersion(ArchiveMixin, Base):
    __tablename__ = "curriculum_versions"
    __table_args__ = (
        CheckConstraint("effective_year BETWEEN 1990 AND 2100", name="effective_year"),
        Index(
            "uq_curriculum_versions_course_year",
            "course_id",
            "effective_year",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    course_id: Mapped[uuid.UUID] = fk("courses.id")
    effective_year: Mapped[int] = mapped_column(SmallInteger)


class Curriculum(ArchiveMixin, Base):
    __tablename__ = "curriculum"
    __table_args__ = (
        CheckConstraint("year_level BETWEEN 1 AND 20", name="year_level"),
        Index(
            "uq_curriculum_version_subject_year_semester",
            "version_id",
            "subject_id",
            "year_level",
            "semester_type_id",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    version_id: Mapped[uuid.UUID] = fk("curriculum_versions.id")
    subject_id: Mapped[uuid.UUID] = fk("subjects.id")
    year_level: Mapped[int] = mapped_column(SmallInteger)
    semester_type_id: Mapped[uuid.UUID] = fk("semester_types.id")


class TesdaBatch(ArchiveMixin, Base):
    __tablename__ = "tesda_batches"
    __table_args__ = (
        CheckConstraint("year_level BETWEEN 1 AND 20", name="year_level"),
        CheckConstraint("(start_date IS NULL) = (end_date IS NULL)", name="dates_both_or_none"),
        CheckConstraint("end_date >= start_date", name="date_order"),
        Index(
            "uq_tesda_batches_term_course_year",
            "term_id",
            "course_id",
            "year_level",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    term_id: Mapped[uuid.UUID] = fk("academic_terms.id")
    course_id: Mapped[uuid.UUID] = fk("courses.id")
    year_level: Mapped[int] = mapped_column(SmallInteger)
    start_date: Mapped[date | None] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
