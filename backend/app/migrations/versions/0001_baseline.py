"""baseline schema (B0)

Revision ID: 0001
Revises:
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "admin_account",
        sa.Column("id", sa.SmallInteger(), server_default=sa.text("1"), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("theme", sa.Text(), nullable=True),
        sa.Column(
            "recovery_attempts", sa.SmallInteger(), server_default=sa.text("0"), nullable=False
        ),
        sa.Column("recovery_locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("login_failures", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("login_blocked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "password_changed_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_admin_account")),
        sa.CheckConstraint("id = 1", name=op.f("ck_admin_account_single_row")),
        sa.CheckConstraint("login_failures >= 0", name=op.f("ck_admin_account_login_failures")),
        sa.CheckConstraint(
            "recovery_attempts >= 0", name=op.f("ck_admin_account_recovery_attempts")
        ),
        sa.CheckConstraint(
            "theme IS NULL OR theme IN ('system', 'light', 'dark')",
            name=op.f("ck_admin_account_theme"),
        ),
    )

    op.create_table(
        "buildings",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_buildings")),
    )
    op.create_index(
        op.f("uq_buildings_name"),
        "buildings",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "departments",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_departments")),
    )
    op.create_index(
        op.f("uq_departments_name"),
        "departments",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "employment_types",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("min_units", sa.SmallInteger(), nullable=False),
        sa.Column("max_units", sa.SmallInteger(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_employment_types")),
        sa.CheckConstraint(
            "min_units >= 0 AND min_units <= max_units AND max_units <= 99",
            name=op.f("ck_employment_types_units"),
        ),
    )
    op.create_index(
        op.f("uq_employment_types_name"),
        "employment_types",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "programs",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("min_year", sa.SmallInteger(), nullable=False),
        sa.Column("max_year", sa.SmallInteger(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_programs")),
        sa.CheckConstraint(
            "min_year >= 1 AND min_year <= max_year AND max_year <= 20",
            name=op.f("ck_programs_years"),
        ),
    )
    op.create_index(
        op.f("uq_programs_name"),
        "programs",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "reset_tokens",
        sa.Column("token_hash", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("token_hash", name=op.f("pk_reset_tokens")),
    )
    op.create_index(op.f("ix_reset_tokens_expires_at"), "reset_tokens", ["expires_at"])

    op.create_table(
        "room_types",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_room_types")),
    )
    op.create_index(
        op.f("uq_room_types_name"),
        "room_types",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "security_questions",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("answer_hash", sa.Text(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_security_questions")),
        sa.CheckConstraint("text <> ''", name=op.f("ck_security_questions_text_not_empty")),
        sa.CheckConstraint("position >= 1", name=op.f("ck_security_questions_position")),
    )
    op.create_index(
        op.f("uq_security_questions_position"),
        "security_questions",
        ["position"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "semester_types",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False),
        sa.Column("aliases", sa.Text(), server_default=sa.text("''"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_semester_types")),
        sa.CheckConstraint(
            "sort_order BETWEEN 1 AND 99", name=op.f("ck_semester_types_sort_order")
        ),
        sa.CheckConstraint(
            "char_length(code) BETWEEN 1 AND 3", name=op.f("ck_semester_types_code_length")
        ),
    )
    op.create_index(
        op.f("uq_semester_types_code"),
        "semester_types",
        ["code"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )
    op.create_index(
        op.f("uq_semester_types_name"),
        "semester_types",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "sessions",
        sa.Column("token_hash", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("token_hash", name=op.f("pk_sessions")),
    )
    op.create_index(op.f("ix_sessions_expires_at"), "sessions", ["expires_at"])

    op.create_table(
        "time_shifts",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_time_shifts")),
        sa.CheckConstraint("end_time > start_time", name=op.f("ck_time_shifts_time_order")),
    )
    op.create_index(
        op.f("uq_time_shifts_name"),
        "time_shifts",
        [sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "unit_rules",
        sa.Column("unit_type", sa.Text(), nullable=False),
        sa.Column("hours_per_unit", sa.Numeric(precision=4, scale=2), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("unit_type", name=op.f("pk_unit_rules")),
        sa.CheckConstraint(
            "hours_per_unit > 0 AND hours_per_unit <= 10", name=op.f("ck_unit_rules_hours_per_unit")
        ),
        sa.CheckConstraint("unit_type IN ('lecture', 'lab')", name=op.f("ck_unit_rules_unit_type")),
    )

    op.create_table(
        "academic_terms",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("academic_year", sa.Text(), nullable=False),
        sa.Column("semester_type_id", sa.Uuid(), nullable=False),
        sa.Column("is_archived", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("finalized_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_academic_terms")),
        sa.ForeignKeyConstraint(
            ["semester_type_id"],
            ["semester_types.id"],
            name=op.f("fk_academic_terms_semester_type_id_semester_types"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "academic_year ~ '^\\d{4}-\\d{4}$'", name=op.f("ck_academic_terms_academic_year")
        ),
    )
    op.create_index(
        op.f("ix_academic_terms_semester_type_id"), "academic_terms", ["semester_type_id"]
    )
    op.create_index(
        op.f("uq_academic_terms_year_semester"),
        "academic_terms",
        ["academic_year", "semester_type_id"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "courses",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("department_id", sa.Uuid(), nullable=False),
        sa.Column("program_id", sa.Uuid(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_courses")),
        sa.ForeignKeyConstraint(
            ["department_id"],
            ["departments.id"],
            name=op.f("fk_courses_department_id_departments"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["program_id"],
            ["programs.id"],
            name=op.f("fk_courses_program_id_programs"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("code ~ '^[A-Z][A-Z0-9-]*$'", name=op.f("ck_courses_code_format")),
    )
    op.create_index(op.f("ix_courses_department_id"), "courses", ["department_id"])
    op.create_index(op.f("ix_courses_program_id"), "courses", ["program_id"])
    op.create_index(
        op.f("uq_courses_code"),
        "courses",
        ["code"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )
    op.create_index(
        op.f("uq_courses_department_name"),
        "courses",
        ["department_id", sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "faculties",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("department_id", sa.Uuid(), nullable=True),
        sa.Column("employment_type_id", sa.Uuid(), nullable=True),
        sa.Column(
            "teaches_all_levels", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("can_teach_all", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_faculties")),
        sa.ForeignKeyConstraint(
            ["department_id"],
            ["departments.id"],
            name=op.f("fk_faculties_department_id_departments"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["employment_type_id"],
            ["employment_types.id"],
            name=op.f("fk_faculties_employment_type_id_employment_types"),
            ondelete="RESTRICT",
        ),
    )
    op.create_index(op.f("ix_faculties_department_id"), "faculties", ["department_id"])
    op.create_index(op.f("ix_faculties_employment_type_id"), "faculties", ["employment_type_id"])
    op.create_index(
        op.f("uq_faculties_department_name"),
        "faculties",
        ["department_id", sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL AND department_id IS NOT NULL"),
    )

    op.create_table(
        "rooms",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("building_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("room_type_id", sa.Uuid(), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rooms")),
        sa.ForeignKeyConstraint(
            ["building_id"],
            ["buildings.id"],
            name=op.f("fk_rooms_building_id_buildings"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["room_type_id"],
            ["room_types.id"],
            name=op.f("fk_rooms_room_type_id_room_types"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("capacity BETWEEN 1 AND 2000", name=op.f("ck_rooms_capacity")),
    )
    op.create_index(op.f("ix_rooms_building_id"), "rooms", ["building_id"])
    op.create_index(op.f("ix_rooms_room_type_id"), "rooms", ["room_type_id"])
    op.create_index(
        op.f("uq_rooms_building_name"),
        "rooms",
        ["building_id", sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "subjects",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("lecture_units", sa.SmallInteger(), nullable=False),
        sa.Column("lab_units", sa.SmallInteger(), nullable=False),
        sa.Column("all_semesters", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("lecture_room_type_id", sa.Uuid(), nullable=True),
        sa.Column("lab_room_type_id", sa.Uuid(), nullable=True),
        sa.Column("lecture_sessions", sa.SmallInteger(), nullable=True),
        sa.Column("lab_sessions", sa.SmallInteger(), nullable=True),
        sa.Column("department_id", sa.Uuid(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_subjects")),
        sa.ForeignKeyConstraint(
            ["department_id"],
            ["departments.id"],
            name=op.f("fk_subjects_department_id_departments"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["lab_room_type_id"],
            ["room_types.id"],
            name=op.f("fk_subjects_lab_room_type_id_room_types"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["lecture_room_type_id"],
            ["room_types.id"],
            name=op.f("fk_subjects_lecture_room_type_id_room_types"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "NOT (lecture_units = 0 AND lab_units = 0)",
            name=op.f("ck_subjects_units_not_both_zero"),
        ),
        sa.CheckConstraint(
            "lab_sessions IS NULL OR lab_sessions BETWEEN 1 AND 6",
            name=op.f("ck_subjects_lab_sessions"),
        ),
        sa.CheckConstraint("lab_units BETWEEN 0 AND 30", name=op.f("ck_subjects_lab_units")),
        sa.CheckConstraint(
            "lecture_sessions IS NULL OR lecture_sessions BETWEEN 1 AND 6",
            name=op.f("ck_subjects_lecture_sessions"),
        ),
        sa.CheckConstraint(
            "lecture_units BETWEEN 0 AND 30", name=op.f("ck_subjects_lecture_units")
        ),
    )
    op.create_index(op.f("ix_subjects_department_id"), "subjects", ["department_id"])
    op.create_index(op.f("ix_subjects_lab_room_type_id"), "subjects", ["lab_room_type_id"])
    op.create_index(op.f("ix_subjects_lecture_room_type_id"), "subjects", ["lecture_room_type_id"])
    op.create_index(
        op.f("uq_subjects_code"),
        "subjects",
        [sa.text("upper(replace(code, ' ', ''))")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )
    op.create_index(
        op.f("uq_subjects_title"),
        "subjects",
        [sa.text("lower(title)")],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "app_state",
        sa.Column("id", sa.SmallInteger(), server_default=sa.text("1"), nullable=False),
        sa.Column("workspace_term_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_app_state")),
        sa.ForeignKeyConstraint(
            ["workspace_term_id"],
            ["academic_terms.id"],
            name=op.f("fk_app_state_workspace_term_id_academic_terms"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("id = 1", name=op.f("ck_app_state_single_row")),
    )
    op.create_index(op.f("ix_app_state_workspace_term_id"), "app_state", ["workspace_term_id"])

    op.create_table(
        "blocks",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("course_id", sa.Uuid(), nullable=False),
        sa.Column("year_level", sa.SmallInteger(), nullable=False),
        sa.Column("semester_type_id", sa.Uuid(), nullable=False),
        sa.Column("letter", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("headcount", sa.Integer(), nullable=True),
        sa.Column("merge_eligible", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("time_shift_id", sa.Uuid(), nullable=True),
        sa.Column("custom_start", sa.Time(), nullable=True),
        sa.Column("custom_end", sa.Time(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_blocks")),
        sa.ForeignKeyConstraint(
            ["course_id"],
            ["courses.id"],
            name=op.f("fk_blocks_course_id_courses"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["semester_type_id"],
            ["semester_types.id"],
            name=op.f("fk_blocks_semester_type_id_semester_types"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["time_shift_id"],
            ["time_shifts.id"],
            name=op.f("fk_blocks_time_shift_id_time_shifts"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("year_level BETWEEN 1 AND 20", name=op.f("ck_blocks_year_level")),
        sa.CheckConstraint(
            "headcount IS NULL OR headcount BETWEEN 1 AND 1000", name=op.f("ck_blocks_headcount")
        ),
        sa.CheckConstraint("custom_end > custom_start", name=op.f("ck_blocks_custom_time_order")),
        sa.CheckConstraint(
            "(custom_start IS NULL) = (custom_end IS NULL)",
            name=op.f("ck_blocks_custom_both_or_none"),
        ),
        sa.CheckConstraint(
            "NOT (time_shift_id IS NOT NULL AND custom_start IS NOT NULL)",
            name=op.f("ck_blocks_shift_xor_custom"),
        ),
        sa.CheckConstraint("letter ~ '^[A-Z]{1,2}$'", name=op.f("ck_blocks_letter")),
    )
    op.create_index(op.f("ix_blocks_course_id"), "blocks", ["course_id"])
    op.create_index(op.f("ix_blocks_semester_type_id"), "blocks", ["semester_type_id"])
    op.create_index(op.f("ix_blocks_time_shift_id"), "blocks", ["time_shift_id"])
    op.create_index(
        op.f("uq_blocks_course_year_semester_letter"),
        "blocks",
        ["course_id", "year_level", "semester_type_id", "letter"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "curriculum_versions",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("course_id", sa.Uuid(), nullable=False),
        sa.Column("effective_year", sa.SmallInteger(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_curriculum_versions")),
        sa.ForeignKeyConstraint(
            ["course_id"],
            ["courses.id"],
            name=op.f("fk_curriculum_versions_course_id_courses"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "effective_year BETWEEN 1990 AND 2100",
            name=op.f("ck_curriculum_versions_effective_year"),
        ),
    )
    op.create_index(op.f("ix_curriculum_versions_course_id"), "curriculum_versions", ["course_id"])
    op.create_index(
        op.f("uq_curriculum_versions_course_year"),
        "curriculum_versions",
        ["course_id", "effective_year"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "faculty_levels",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("faculty_id", sa.Uuid(), nullable=False),
        sa.Column("program_id", sa.Uuid(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_faculty_levels")),
        sa.ForeignKeyConstraint(
            ["faculty_id"],
            ["faculties.id"],
            name=op.f("fk_faculty_levels_faculty_id_faculties"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["program_id"],
            ["programs.id"],
            name=op.f("fk_faculty_levels_program_id_programs"),
            ondelete="RESTRICT",
        ),
    )
    op.create_index(op.f("ix_faculty_levels_faculty_id"), "faculty_levels", ["faculty_id"])
    op.create_index(op.f("ix_faculty_levels_program_id"), "faculty_levels", ["program_id"])
    op.create_index(
        op.f("uq_faculty_levels_pair"),
        "faculty_levels",
        ["faculty_id", "program_id"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "faculty_subjects",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("faculty_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_faculty_subjects")),
        sa.ForeignKeyConstraint(
            ["faculty_id"],
            ["faculties.id"],
            name=op.f("fk_faculty_subjects_faculty_id_faculties"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_faculty_subjects_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
    )
    op.create_index(op.f("ix_faculty_subjects_faculty_id"), "faculty_subjects", ["faculty_id"])
    op.create_index(op.f("ix_faculty_subjects_subject_id"), "faculty_subjects", ["subject_id"])
    op.create_index(
        op.f("uq_faculty_subjects_pair"),
        "faculty_subjects",
        ["faculty_id", "subject_id"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "faculty_time_windows",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("faculty_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Text(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_faculty_time_windows")),
        sa.ForeignKeyConstraint(
            ["faculty_id"],
            ["faculties.id"],
            name=op.f("fk_faculty_time_windows_faculty_id_faculties"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "end_time > start_time", name=op.f("ck_faculty_time_windows_time_order")
        ),
        sa.CheckConstraint(
            "day IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')",
            name=op.f("ck_faculty_time_windows_day"),
        ),
    )
    op.create_index(
        op.f("ix_faculty_time_windows_faculty_id"), "faculty_time_windows", ["faculty_id"]
    )

    op.create_table(
        "room_priority_rules",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("room_id", sa.Uuid(), nullable=False),
        sa.Column("department_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Text(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_room_priority_rules")),
        sa.ForeignKeyConstraint(
            ["department_id"],
            ["departments.id"],
            name=op.f("fk_room_priority_rules_department_id_departments"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["room_id"],
            ["rooms.id"],
            name=op.f("fk_room_priority_rules_room_id_rooms"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "day IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')",
            name=op.f("ck_room_priority_rules_day"),
        ),
        sa.CheckConstraint("end_time > start_time", name=op.f("ck_room_priority_rules_time_order")),
    )
    op.create_index(
        op.f("ix_room_priority_rules_department_id"), "room_priority_rules", ["department_id"]
    )
    op.create_index(
        op.f("ix_room_priority_rules_room_day"), "room_priority_rules", ["room_id", "day"]
    )
    op.create_index(op.f("ix_room_priority_rules_room_id"), "room_priority_rules", ["room_id"])

    op.create_table(
        "subject_semesters",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("semester_type_id", sa.Uuid(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_subject_semesters")),
        sa.ForeignKeyConstraint(
            ["semester_type_id"],
            ["semester_types.id"],
            name=op.f("fk_subject_semesters_semester_type_id_semester_types"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_subject_semesters_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
    )
    op.create_index(
        op.f("ix_subject_semesters_semester_type_id"), "subject_semesters", ["semester_type_id"]
    )
    op.create_index(op.f("ix_subject_semesters_subject_id"), "subject_semesters", ["subject_id"])
    op.create_index(
        op.f("uq_subject_semesters_pair"),
        "subject_semesters",
        ["subject_id", "semester_type_id"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "subject_teacher_priority",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("faculty_id", sa.Uuid(), nullable=False),
        sa.Column("rank", sa.SmallInteger(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_subject_teacher_priority")),
        sa.ForeignKeyConstraint(
            ["faculty_id"],
            ["faculties.id"],
            name=op.f("fk_subject_teacher_priority_faculty_id_faculties"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_subject_teacher_priority_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("rank >= 1", name=op.f("ck_subject_teacher_priority_rank")),
    )
    op.create_index(
        op.f("ix_subject_teacher_priority_faculty_id"), "subject_teacher_priority", ["faculty_id"]
    )
    op.create_index(
        op.f("ix_subject_teacher_priority_subject_id"), "subject_teacher_priority", ["subject_id"]
    )
    op.create_index(
        op.f("uq_subject_teacher_priority_pair"),
        "subject_teacher_priority",
        ["subject_id", "faculty_id"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )
    op.create_index(
        op.f("uq_subject_teacher_priority_rank"),
        "subject_teacher_priority",
        ["subject_id", "rank"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "tesda_batches",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("term_id", sa.Uuid(), nullable=False),
        sa.Column("course_id", sa.Uuid(), nullable=False),
        sa.Column("year_level", sa.SmallInteger(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tesda_batches")),
        sa.ForeignKeyConstraint(
            ["course_id"],
            ["courses.id"],
            name=op.f("fk_tesda_batches_course_id_courses"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["term_id"],
            ["academic_terms.id"],
            name=op.f("fk_tesda_batches_term_id_academic_terms"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("year_level BETWEEN 1 AND 20", name=op.f("ck_tesda_batches_year_level")),
        sa.CheckConstraint("end_date >= start_date", name=op.f("ck_tesda_batches_date_order")),
        sa.CheckConstraint(
            "(start_date IS NULL) = (end_date IS NULL)",
            name=op.f("ck_tesda_batches_dates_both_or_none"),
        ),
    )
    op.create_index(op.f("ix_tesda_batches_course_id"), "tesda_batches", ["course_id"])
    op.create_index(op.f("ix_tesda_batches_term_id"), "tesda_batches", ["term_id"])
    op.create_index(
        op.f("uq_tesda_batches_term_course_year"),
        "tesda_batches",
        ["term_id", "course_id", "year_level"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "curriculum",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("version_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("year_level", sa.SmallInteger(), nullable=False),
        sa.Column("semester_type_id", sa.Uuid(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_curriculum")),
        sa.ForeignKeyConstraint(
            ["semester_type_id"],
            ["semester_types.id"],
            name=op.f("fk_curriculum_semester_type_id_semester_types"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_curriculum_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["version_id"],
            ["curriculum_versions.id"],
            name=op.f("fk_curriculum_version_id_curriculum_versions"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint("year_level BETWEEN 1 AND 20", name=op.f("ck_curriculum_year_level")),
    )
    op.create_index(op.f("ix_curriculum_semester_type_id"), "curriculum", ["semester_type_id"])
    op.create_index(op.f("ix_curriculum_subject_id"), "curriculum", ["subject_id"])
    op.create_index(op.f("ix_curriculum_version_id"), "curriculum", ["version_id"])
    op.create_index(
        op.f("uq_curriculum_version_subject_year_semester"),
        "curriculum",
        ["version_id", "subject_id", "year_level", "semester_type_id"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )

    op.create_table(
        "schedule_entries",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("term_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("block_id", sa.Uuid(), nullable=False),
        sa.Column("room_id", sa.Uuid(), nullable=True),
        sa.Column("faculty_id", sa.Uuid(), nullable=True),
        sa.Column("session_type", sa.Text(), nullable=False),
        sa.Column("day", sa.Text(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("merged_group_id", sa.Uuid(), nullable=True),
        sa.Column("is_borrowed", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("standby_room_id", sa.Uuid(), nullable=True),
        sa.Column(
            "is_manual_override", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("batch_id", sa.Uuid(), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_entries")),
        sa.ForeignKeyConstraint(
            ["batch_id"],
            ["tesda_batches.id"],
            name=op.f("fk_schedule_entries_batch_id_tesda_batches"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["block_id"],
            ["blocks.id"],
            name=op.f("fk_schedule_entries_block_id_blocks"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["faculty_id"],
            ["faculties.id"],
            name=op.f("fk_schedule_entries_faculty_id_faculties"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["room_id"],
            ["rooms.id"],
            name=op.f("fk_schedule_entries_room_id_rooms"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["standby_room_id"],
            ["rooms.id"],
            name=op.f("fk_schedule_entries_standby_room_id_rooms"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_schedule_entries_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["term_id"],
            ["academic_terms.id"],
            name=op.f("fk_schedule_entries_term_id_academic_terms"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "day IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')",
            name=op.f("ck_schedule_entries_day"),
        ),
        sa.CheckConstraint("end_time > start_time", name=op.f("ck_schedule_entries_time_order")),
        sa.CheckConstraint(
            "is_borrowed = (standby_room_id IS NOT NULL)",
            name=op.f("ck_schedule_entries_borrowed_has_standby"),
        ),
        sa.CheckConstraint(
            "session_type IN ('lecture', 'lab')", name=op.f("ck_schedule_entries_session_type")
        ),
    )
    op.create_index(op.f("ix_schedule_entries_batch_id"), "schedule_entries", ["batch_id"])
    op.create_index(op.f("ix_schedule_entries_block_id"), "schedule_entries", ["block_id"])
    op.create_index(op.f("ix_schedule_entries_faculty_id"), "schedule_entries", ["faculty_id"])
    op.create_index(
        op.f("ix_schedule_entries_merged_group_id"), "schedule_entries", ["merged_group_id"]
    )
    op.create_index(op.f("ix_schedule_entries_room_id"), "schedule_entries", ["room_id"])
    op.create_index(
        op.f("ix_schedule_entries_standby_room_id"), "schedule_entries", ["standby_room_id"]
    )
    op.create_index(op.f("ix_schedule_entries_subject_id"), "schedule_entries", ["subject_id"])
    op.create_index(
        op.f("ix_schedule_entries_term_faculty"), "schedule_entries", ["term_id", "faculty_id"]
    )
    op.create_index(op.f("ix_schedule_entries_term_id"), "schedule_entries", ["term_id"])
    op.create_index(
        op.f("ix_schedule_entries_term_room"), "schedule_entries", ["term_id", "room_id"]
    )

    op.create_table(
        "schedule_exceptions",
        sa.Column("id", sa.Uuid(), server_default=sa.text("uuidv7()"), nullable=False),
        sa.Column("term_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.Text(), server_default=sa.text("'Open'"), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=True),
        sa.Column("block_id", sa.Uuid(), nullable=True),
        sa.Column("session_type", sa.Text(), nullable=True),
        sa.Column("detail", sa.Text(), server_default=sa.text("''"), nullable=False),
        sa.Column("entry_id", sa.Uuid(), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_request_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_exceptions")),
        sa.ForeignKeyConstraint(
            ["block_id"],
            ["blocks.id"],
            name=op.f("fk_schedule_exceptions_block_id_blocks"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["entry_id"],
            ["schedule_entries.id"],
            name=op.f("fk_schedule_exceptions_entry_id_schedule_entries"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_schedule_exceptions_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["term_id"],
            ["academic_terms.id"],
            name=op.f("fk_schedule_exceptions_term_id_academic_terms"),
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "(status = 'Resolved') = (resolved_at IS NOT NULL)",
            name=op.f("ck_schedule_exceptions_resolved_at"),
        ),
        sa.CheckConstraint(
            "reason IN ('No Room Available', 'No Qualified Teacher Available', 'Schedule Clash', 'No Curriculum', 'Subject Not Offered', 'Faculty Departure')",
            name=op.f("ck_schedule_exceptions_reason"),
        ),
        sa.CheckConstraint(
            "status IN ('Open', 'Resolved')", name=op.f("ck_schedule_exceptions_status")
        ),
        sa.CheckConstraint(
            "session_type IS NULL OR session_type IN ('lecture', 'lab')",
            name=op.f("ck_schedule_exceptions_session_type"),
        ),
    )
    op.create_index(op.f("ix_schedule_exceptions_block_id"), "schedule_exceptions", ["block_id"])
    op.create_index(op.f("ix_schedule_exceptions_entry_id"), "schedule_exceptions", ["entry_id"])
    op.create_index(
        op.f("ix_schedule_exceptions_subject_id"), "schedule_exceptions", ["subject_id"]
    )
    op.create_index(op.f("ix_schedule_exceptions_term_id"), "schedule_exceptions", ["term_id"])
    op.create_index(
        op.f("ix_schedule_exceptions_term_status"), "schedule_exceptions", ["term_id", "status"]
    )


def downgrade() -> None:
    # Development only: production never drops data (ADR-M07).
    op.drop_table("schedule_exceptions")
    op.drop_table("schedule_entries")
    op.drop_table("curriculum")
    op.drop_table("tesda_batches")
    op.drop_table("subject_teacher_priority")
    op.drop_table("subject_semesters")
    op.drop_table("room_priority_rules")
    op.drop_table("faculty_time_windows")
    op.drop_table("faculty_subjects")
    op.drop_table("faculty_levels")
    op.drop_table("curriculum_versions")
    op.drop_table("blocks")
    op.drop_table("app_state")
    op.drop_table("subjects")
    op.drop_table("rooms")
    op.drop_table("faculties")
    op.drop_table("courses")
    op.drop_table("academic_terms")
    op.drop_table("unit_rules")
    op.drop_table("time_shifts")
    op.drop_table("sessions")
    op.drop_table("semester_types")
    op.drop_table("security_questions")
    op.drop_table("room_types")
    op.drop_table("reset_tokens")
    op.drop_table("programs")
    op.drop_table("employment_types")
    op.drop_table("departments")
    op.drop_table("buildings")
    op.drop_table("admin_account")
