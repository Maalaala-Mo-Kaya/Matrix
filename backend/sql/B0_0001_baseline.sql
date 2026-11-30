BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 0001

CREATE TABLE admin_account (
    id SMALLINT DEFAULT 1 NOT NULL, 
    password_hash TEXT NOT NULL, 
    theme TEXT, 
    recovery_attempts SMALLINT DEFAULT 0 NOT NULL, 
    recovery_locked_until TIMESTAMP WITH TIME ZONE, 
    login_failures SMALLINT DEFAULT 0 NOT NULL, 
    login_blocked_until TIMESTAMP WITH TIME ZONE, 
    password_changed_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    CONSTRAINT pk_admin_account PRIMARY KEY (id), 
    CONSTRAINT ck_admin_account_single_row CHECK (id = 1), 
    CONSTRAINT ck_admin_account_login_failures CHECK (login_failures >= 0), 
    CONSTRAINT ck_admin_account_recovery_attempts CHECK (recovery_attempts >= 0), 
    CONSTRAINT ck_admin_account_theme CHECK (theme IS NULL OR theme IN ('system', 'light', 'dark'))
);

CREATE TABLE buildings (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_buildings PRIMARY KEY (id)
);

CREATE UNIQUE INDEX uq_buildings_name ON buildings (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE departments (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_departments PRIMARY KEY (id)
);

CREATE UNIQUE INDEX uq_departments_name ON departments (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE employment_types (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    min_units SMALLINT NOT NULL, 
    max_units SMALLINT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_employment_types PRIMARY KEY (id), 
    CONSTRAINT ck_employment_types_units CHECK (min_units >= 0 AND min_units <= max_units AND max_units <= 99)
);

CREATE UNIQUE INDEX uq_employment_types_name ON employment_types (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE programs (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    min_year SMALLINT NOT NULL, 
    max_year SMALLINT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_programs PRIMARY KEY (id), 
    CONSTRAINT ck_programs_years CHECK (min_year >= 1 AND min_year <= max_year AND max_year <= 20)
);

CREATE UNIQUE INDEX uq_programs_name ON programs (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE reset_tokens (
    token_hash TEXT NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    used_at TIMESTAMP WITH TIME ZONE, 
    revoked_at TIMESTAMP WITH TIME ZONE, 
    CONSTRAINT pk_reset_tokens PRIMARY KEY (token_hash)
);

CREATE INDEX ix_reset_tokens_expires_at ON reset_tokens (expires_at);

CREATE TABLE room_types (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_room_types PRIMARY KEY (id)
);

CREATE UNIQUE INDEX uq_room_types_name ON room_types (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE security_questions (
    id UUID DEFAULT uuidv7() NOT NULL, 
    position SMALLINT NOT NULL, 
    text TEXT NOT NULL, 
    answer_hash TEXT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_security_questions PRIMARY KEY (id), 
    CONSTRAINT ck_security_questions_text_not_empty CHECK (text <> ''), 
    CONSTRAINT ck_security_questions_position CHECK (position >= 1)
);

CREATE UNIQUE INDEX uq_security_questions_position ON security_questions (position) WHERE archived_at IS NULL;

CREATE TABLE semester_types (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    code TEXT NOT NULL, 
    sort_order SMALLINT NOT NULL, 
    aliases TEXT DEFAULT '' NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_semester_types PRIMARY KEY (id), 
    CONSTRAINT ck_semester_types_sort_order CHECK (sort_order BETWEEN 1 AND 99), 
    CONSTRAINT ck_semester_types_code_length CHECK (char_length(code) BETWEEN 1 AND 3)
);

CREATE UNIQUE INDEX uq_semester_types_code ON semester_types (code) WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_semester_types_name ON semester_types (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE sessions (
    token_hash TEXT NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    revoked_at TIMESTAMP WITH TIME ZONE, 
    CONSTRAINT pk_sessions PRIMARY KEY (token_hash)
);

CREATE INDEX ix_sessions_expires_at ON sessions (expires_at);

CREATE TABLE time_shifts (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    start_time TIME WITHOUT TIME ZONE NOT NULL, 
    end_time TIME WITHOUT TIME ZONE NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_time_shifts PRIMARY KEY (id), 
    CONSTRAINT ck_time_shifts_time_order CHECK (end_time > start_time)
);

CREATE UNIQUE INDEX uq_time_shifts_name ON time_shifts (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE unit_rules (
    unit_type TEXT NOT NULL, 
    hours_per_unit NUMERIC(4, 2) NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_unit_rules PRIMARY KEY (unit_type), 
    CONSTRAINT ck_unit_rules_hours_per_unit CHECK (hours_per_unit > 0 AND hours_per_unit <= 10), 
    CONSTRAINT ck_unit_rules_unit_type CHECK (unit_type IN ('lecture', 'lab'))
);

CREATE TABLE academic_terms (
    id UUID DEFAULT uuidv7() NOT NULL, 
    academic_year TEXT NOT NULL, 
    semester_type_id UUID NOT NULL, 
    is_archived BOOLEAN DEFAULT false NOT NULL, 
    finalized_at TIMESTAMP WITH TIME ZONE, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    CONSTRAINT pk_academic_terms PRIMARY KEY (id), 
    CONSTRAINT fk_academic_terms_semester_type_id_semester_types FOREIGN KEY(semester_type_id) REFERENCES semester_types (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_academic_terms_academic_year CHECK (academic_year ~ '^\d{4}-\d{4}$')
);

CREATE INDEX ix_academic_terms_semester_type_id ON academic_terms (semester_type_id);

CREATE UNIQUE INDEX uq_academic_terms_year_semester ON academic_terms (academic_year, semester_type_id) WHERE archived_at IS NULL;

CREATE TABLE courses (
    id UUID DEFAULT uuidv7() NOT NULL, 
    code TEXT NOT NULL, 
    name TEXT NOT NULL, 
    department_id UUID NOT NULL, 
    program_id UUID NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_courses PRIMARY KEY (id), 
    CONSTRAINT fk_courses_department_id_departments FOREIGN KEY(department_id) REFERENCES departments (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_courses_program_id_programs FOREIGN KEY(program_id) REFERENCES programs (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_courses_code_format CHECK (code ~ '^[A-Z][A-Z0-9-]*$')
);

CREATE INDEX ix_courses_department_id ON courses (department_id);

CREATE INDEX ix_courses_program_id ON courses (program_id);

CREATE UNIQUE INDEX uq_courses_code ON courses (code) WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_courses_department_name ON courses (department_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE faculties (
    id UUID DEFAULT uuidv7() NOT NULL, 
    name TEXT NOT NULL, 
    department_id UUID, 
    employment_type_id UUID, 
    teaches_all_levels BOOLEAN DEFAULT false NOT NULL, 
    can_teach_all BOOLEAN DEFAULT false NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_faculties PRIMARY KEY (id), 
    CONSTRAINT fk_faculties_department_id_departments FOREIGN KEY(department_id) REFERENCES departments (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_faculties_employment_type_id_employment_types FOREIGN KEY(employment_type_id) REFERENCES employment_types (id) ON DELETE RESTRICT
);

CREATE INDEX ix_faculties_department_id ON faculties (department_id);

CREATE INDEX ix_faculties_employment_type_id ON faculties (employment_type_id);

CREATE UNIQUE INDEX uq_faculties_department_name ON faculties (department_id, lower(name)) WHERE archived_at IS NULL AND department_id IS NOT NULL;

CREATE TABLE rooms (
    id UUID DEFAULT uuidv7() NOT NULL, 
    building_id UUID NOT NULL, 
    name TEXT NOT NULL, 
    room_type_id UUID NOT NULL, 
    capacity INTEGER NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_rooms PRIMARY KEY (id), 
    CONSTRAINT fk_rooms_building_id_buildings FOREIGN KEY(building_id) REFERENCES buildings (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_rooms_room_type_id_room_types FOREIGN KEY(room_type_id) REFERENCES room_types (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_rooms_capacity CHECK (capacity BETWEEN 1 AND 2000)
);

CREATE INDEX ix_rooms_building_id ON rooms (building_id);

CREATE INDEX ix_rooms_room_type_id ON rooms (room_type_id);

CREATE UNIQUE INDEX uq_rooms_building_name ON rooms (building_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE subjects (
    id UUID DEFAULT uuidv7() NOT NULL, 
    code TEXT NOT NULL, 
    title TEXT NOT NULL, 
    lecture_units SMALLINT NOT NULL, 
    lab_units SMALLINT NOT NULL, 
    all_semesters BOOLEAN DEFAULT true NOT NULL, 
    lecture_room_type_id UUID, 
    lab_room_type_id UUID, 
    lecture_sessions SMALLINT, 
    lab_sessions SMALLINT, 
    department_id UUID, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_subjects PRIMARY KEY (id), 
    CONSTRAINT fk_subjects_department_id_departments FOREIGN KEY(department_id) REFERENCES departments (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_subjects_lab_room_type_id_room_types FOREIGN KEY(lab_room_type_id) REFERENCES room_types (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_subjects_lecture_room_type_id_room_types FOREIGN KEY(lecture_room_type_id) REFERENCES room_types (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_subjects_units_not_both_zero CHECK (NOT (lecture_units = 0 AND lab_units = 0)), 
    CONSTRAINT ck_subjects_lab_sessions CHECK (lab_sessions IS NULL OR lab_sessions BETWEEN 1 AND 6), 
    CONSTRAINT ck_subjects_lab_units CHECK (lab_units BETWEEN 0 AND 30), 
    CONSTRAINT ck_subjects_lecture_sessions CHECK (lecture_sessions IS NULL OR lecture_sessions BETWEEN 1 AND 6), 
    CONSTRAINT ck_subjects_lecture_units CHECK (lecture_units BETWEEN 0 AND 30)
);

CREATE INDEX ix_subjects_department_id ON subjects (department_id);

CREATE INDEX ix_subjects_lab_room_type_id ON subjects (lab_room_type_id);

CREATE INDEX ix_subjects_lecture_room_type_id ON subjects (lecture_room_type_id);

CREATE UNIQUE INDEX uq_subjects_code ON subjects (upper(replace(code, ' ', ''))) WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_subjects_title ON subjects (lower(title)) WHERE archived_at IS NULL;

CREATE TABLE app_state (
    id SMALLINT DEFAULT 1 NOT NULL, 
    workspace_term_id UUID, 
    CONSTRAINT pk_app_state PRIMARY KEY (id), 
    CONSTRAINT fk_app_state_workspace_term_id_academic_terms FOREIGN KEY(workspace_term_id) REFERENCES academic_terms (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_app_state_single_row CHECK (id = 1)
);

CREATE INDEX ix_app_state_workspace_term_id ON app_state (workspace_term_id);

CREATE TABLE blocks (
    id UUID DEFAULT uuidv7() NOT NULL, 
    course_id UUID NOT NULL, 
    year_level SMALLINT NOT NULL, 
    semester_type_id UUID NOT NULL, 
    letter TEXT NOT NULL, 
    name TEXT NOT NULL, 
    headcount INTEGER, 
    merge_eligible BOOLEAN DEFAULT false NOT NULL, 
    time_shift_id UUID, 
    custom_start TIME WITHOUT TIME ZONE, 
    custom_end TIME WITHOUT TIME ZONE, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_blocks PRIMARY KEY (id), 
    CONSTRAINT fk_blocks_course_id_courses FOREIGN KEY(course_id) REFERENCES courses (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_blocks_semester_type_id_semester_types FOREIGN KEY(semester_type_id) REFERENCES semester_types (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_blocks_time_shift_id_time_shifts FOREIGN KEY(time_shift_id) REFERENCES time_shifts (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_blocks_year_level CHECK (year_level BETWEEN 1 AND 20), 
    CONSTRAINT ck_blocks_headcount CHECK (headcount IS NULL OR headcount BETWEEN 1 AND 1000), 
    CONSTRAINT ck_blocks_custom_time_order CHECK (custom_end > custom_start), 
    CONSTRAINT ck_blocks_custom_both_or_none CHECK ((custom_start IS NULL) = (custom_end IS NULL)), 
    CONSTRAINT ck_blocks_shift_xor_custom CHECK (NOT (time_shift_id IS NOT NULL AND custom_start IS NOT NULL)), 
    CONSTRAINT ck_blocks_letter CHECK (letter ~ '^[A-Z]{1,2}$')
);

CREATE INDEX ix_blocks_course_id ON blocks (course_id);

CREATE INDEX ix_blocks_semester_type_id ON blocks (semester_type_id);

CREATE INDEX ix_blocks_time_shift_id ON blocks (time_shift_id);

CREATE UNIQUE INDEX uq_blocks_course_year_semester_letter ON blocks (course_id, year_level, semester_type_id, letter) WHERE archived_at IS NULL;

CREATE TABLE curriculum_versions (
    id UUID DEFAULT uuidv7() NOT NULL, 
    course_id UUID NOT NULL, 
    effective_year SMALLINT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_curriculum_versions PRIMARY KEY (id), 
    CONSTRAINT fk_curriculum_versions_course_id_courses FOREIGN KEY(course_id) REFERENCES courses (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_curriculum_versions_effective_year CHECK (effective_year BETWEEN 1990 AND 2100)
);

CREATE INDEX ix_curriculum_versions_course_id ON curriculum_versions (course_id);

CREATE UNIQUE INDEX uq_curriculum_versions_course_year ON curriculum_versions (course_id, effective_year) WHERE archived_at IS NULL;

CREATE TABLE faculty_levels (
    id UUID DEFAULT uuidv7() NOT NULL, 
    faculty_id UUID NOT NULL, 
    program_id UUID NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_faculty_levels PRIMARY KEY (id), 
    CONSTRAINT fk_faculty_levels_faculty_id_faculties FOREIGN KEY(faculty_id) REFERENCES faculties (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_faculty_levels_program_id_programs FOREIGN KEY(program_id) REFERENCES programs (id) ON DELETE RESTRICT
);

CREATE INDEX ix_faculty_levels_faculty_id ON faculty_levels (faculty_id);

CREATE INDEX ix_faculty_levels_program_id ON faculty_levels (program_id);

CREATE UNIQUE INDEX uq_faculty_levels_pair ON faculty_levels (faculty_id, program_id) WHERE archived_at IS NULL;

CREATE TABLE faculty_subjects (
    id UUID DEFAULT uuidv7() NOT NULL, 
    faculty_id UUID NOT NULL, 
    subject_id UUID NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_faculty_subjects PRIMARY KEY (id), 
    CONSTRAINT fk_faculty_subjects_faculty_id_faculties FOREIGN KEY(faculty_id) REFERENCES faculties (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_faculty_subjects_subject_id_subjects FOREIGN KEY(subject_id) REFERENCES subjects (id) ON DELETE RESTRICT
);

CREATE INDEX ix_faculty_subjects_faculty_id ON faculty_subjects (faculty_id);

CREATE INDEX ix_faculty_subjects_subject_id ON faculty_subjects (subject_id);

CREATE UNIQUE INDEX uq_faculty_subjects_pair ON faculty_subjects (faculty_id, subject_id) WHERE archived_at IS NULL;

CREATE TABLE faculty_time_windows (
    id UUID DEFAULT uuidv7() NOT NULL, 
    faculty_id UUID NOT NULL, 
    day TEXT NOT NULL, 
    start_time TIME WITHOUT TIME ZONE NOT NULL, 
    end_time TIME WITHOUT TIME ZONE NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_faculty_time_windows PRIMARY KEY (id), 
    CONSTRAINT fk_faculty_time_windows_faculty_id_faculties FOREIGN KEY(faculty_id) REFERENCES faculties (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_faculty_time_windows_time_order CHECK (end_time > start_time), 
    CONSTRAINT ck_faculty_time_windows_day CHECK (day IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'))
);

CREATE INDEX ix_faculty_time_windows_faculty_id ON faculty_time_windows (faculty_id);

CREATE TABLE room_priority_rules (
    id UUID DEFAULT uuidv7() NOT NULL, 
    room_id UUID NOT NULL, 
    department_id UUID NOT NULL, 
    day TEXT NOT NULL, 
    start_time TIME WITHOUT TIME ZONE NOT NULL, 
    end_time TIME WITHOUT TIME ZONE NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_room_priority_rules PRIMARY KEY (id), 
    CONSTRAINT fk_room_priority_rules_department_id_departments FOREIGN KEY(department_id) REFERENCES departments (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_room_priority_rules_room_id_rooms FOREIGN KEY(room_id) REFERENCES rooms (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_room_priority_rules_day CHECK (day IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')), 
    CONSTRAINT ck_room_priority_rules_time_order CHECK (end_time > start_time)
);

CREATE INDEX ix_room_priority_rules_department_id ON room_priority_rules (department_id);

CREATE INDEX ix_room_priority_rules_room_day ON room_priority_rules (room_id, day);

CREATE INDEX ix_room_priority_rules_room_id ON room_priority_rules (room_id);

CREATE TABLE subject_semesters (
    id UUID DEFAULT uuidv7() NOT NULL, 
    subject_id UUID NOT NULL, 
    semester_type_id UUID NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_subject_semesters PRIMARY KEY (id), 
    CONSTRAINT fk_subject_semesters_semester_type_id_semester_types FOREIGN KEY(semester_type_id) REFERENCES semester_types (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_subject_semesters_subject_id_subjects FOREIGN KEY(subject_id) REFERENCES subjects (id) ON DELETE RESTRICT
);

CREATE INDEX ix_subject_semesters_semester_type_id ON subject_semesters (semester_type_id);

CREATE INDEX ix_subject_semesters_subject_id ON subject_semesters (subject_id);

CREATE UNIQUE INDEX uq_subject_semesters_pair ON subject_semesters (subject_id, semester_type_id) WHERE archived_at IS NULL;

CREATE TABLE subject_teacher_priority (
    id UUID DEFAULT uuidv7() NOT NULL, 
    subject_id UUID NOT NULL, 
    faculty_id UUID NOT NULL, 
    rank SMALLINT NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_subject_teacher_priority PRIMARY KEY (id), 
    CONSTRAINT fk_subject_teacher_priority_faculty_id_faculties FOREIGN KEY(faculty_id) REFERENCES faculties (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_subject_teacher_priority_subject_id_subjects FOREIGN KEY(subject_id) REFERENCES subjects (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_subject_teacher_priority_rank CHECK (rank >= 1)
);

CREATE INDEX ix_subject_teacher_priority_faculty_id ON subject_teacher_priority (faculty_id);

CREATE INDEX ix_subject_teacher_priority_subject_id ON subject_teacher_priority (subject_id);

CREATE UNIQUE INDEX uq_subject_teacher_priority_pair ON subject_teacher_priority (subject_id, faculty_id) WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_subject_teacher_priority_rank ON subject_teacher_priority (subject_id, rank) WHERE archived_at IS NULL;

CREATE TABLE tesda_batches (
    id UUID DEFAULT uuidv7() NOT NULL, 
    term_id UUID NOT NULL, 
    course_id UUID NOT NULL, 
    year_level SMALLINT NOT NULL, 
    start_date DATE, 
    end_date DATE, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_tesda_batches PRIMARY KEY (id), 
    CONSTRAINT fk_tesda_batches_course_id_courses FOREIGN KEY(course_id) REFERENCES courses (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_tesda_batches_term_id_academic_terms FOREIGN KEY(term_id) REFERENCES academic_terms (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_tesda_batches_year_level CHECK (year_level BETWEEN 1 AND 20), 
    CONSTRAINT ck_tesda_batches_date_order CHECK (end_date >= start_date), 
    CONSTRAINT ck_tesda_batches_dates_both_or_none CHECK ((start_date IS NULL) = (end_date IS NULL))
);

CREATE INDEX ix_tesda_batches_course_id ON tesda_batches (course_id);

CREATE INDEX ix_tesda_batches_term_id ON tesda_batches (term_id);

CREATE UNIQUE INDEX uq_tesda_batches_term_course_year ON tesda_batches (term_id, course_id, year_level) WHERE archived_at IS NULL;

CREATE TABLE curriculum (
    id UUID DEFAULT uuidv7() NOT NULL, 
    version_id UUID NOT NULL, 
    subject_id UUID NOT NULL, 
    year_level SMALLINT NOT NULL, 
    semester_type_id UUID NOT NULL, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    CONSTRAINT pk_curriculum PRIMARY KEY (id), 
    CONSTRAINT fk_curriculum_semester_type_id_semester_types FOREIGN KEY(semester_type_id) REFERENCES semester_types (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_curriculum_subject_id_subjects FOREIGN KEY(subject_id) REFERENCES subjects (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_curriculum_version_id_curriculum_versions FOREIGN KEY(version_id) REFERENCES curriculum_versions (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_curriculum_year_level CHECK (year_level BETWEEN 1 AND 20)
);

CREATE INDEX ix_curriculum_semester_type_id ON curriculum (semester_type_id);

CREATE INDEX ix_curriculum_subject_id ON curriculum (subject_id);

CREATE INDEX ix_curriculum_version_id ON curriculum (version_id);

CREATE UNIQUE INDEX uq_curriculum_version_subject_year_semester ON curriculum (version_id, subject_id, year_level, semester_type_id) WHERE archived_at IS NULL;

CREATE TABLE schedule_entries (
    id UUID DEFAULT uuidv7() NOT NULL, 
    term_id UUID NOT NULL, 
    subject_id UUID NOT NULL, 
    block_id UUID NOT NULL, 
    room_id UUID, 
    faculty_id UUID, 
    session_type TEXT NOT NULL, 
    day TEXT NOT NULL, 
    start_time TIME WITHOUT TIME ZONE NOT NULL, 
    end_time TIME WITHOUT TIME ZONE NOT NULL, 
    merged_group_id UUID, 
    is_borrowed BOOLEAN DEFAULT false NOT NULL, 
    standby_room_id UUID, 
    is_manual_override BOOLEAN DEFAULT false NOT NULL, 
    batch_id UUID, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    CONSTRAINT pk_schedule_entries PRIMARY KEY (id), 
    CONSTRAINT fk_schedule_entries_batch_id_tesda_batches FOREIGN KEY(batch_id) REFERENCES tesda_batches (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_entries_block_id_blocks FOREIGN KEY(block_id) REFERENCES blocks (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_entries_faculty_id_faculties FOREIGN KEY(faculty_id) REFERENCES faculties (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_entries_room_id_rooms FOREIGN KEY(room_id) REFERENCES rooms (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_entries_standby_room_id_rooms FOREIGN KEY(standby_room_id) REFERENCES rooms (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_entries_subject_id_subjects FOREIGN KEY(subject_id) REFERENCES subjects (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_entries_term_id_academic_terms FOREIGN KEY(term_id) REFERENCES academic_terms (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_schedule_entries_day CHECK (day IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')), 
    CONSTRAINT ck_schedule_entries_time_order CHECK (end_time > start_time), 
    CONSTRAINT ck_schedule_entries_borrowed_has_standby CHECK (is_borrowed = (standby_room_id IS NOT NULL)), 
    CONSTRAINT ck_schedule_entries_session_type CHECK (session_type IN ('lecture', 'lab'))
);

CREATE INDEX ix_schedule_entries_batch_id ON schedule_entries (batch_id);

CREATE INDEX ix_schedule_entries_block_id ON schedule_entries (block_id);

CREATE INDEX ix_schedule_entries_faculty_id ON schedule_entries (faculty_id);

CREATE INDEX ix_schedule_entries_merged_group_id ON schedule_entries (merged_group_id);

CREATE INDEX ix_schedule_entries_room_id ON schedule_entries (room_id);

CREATE INDEX ix_schedule_entries_standby_room_id ON schedule_entries (standby_room_id);

CREATE INDEX ix_schedule_entries_subject_id ON schedule_entries (subject_id);

CREATE INDEX ix_schedule_entries_term_faculty ON schedule_entries (term_id, faculty_id);

CREATE INDEX ix_schedule_entries_term_id ON schedule_entries (term_id);

CREATE INDEX ix_schedule_entries_term_room ON schedule_entries (term_id, room_id);

CREATE TABLE schedule_exceptions (
    id UUID DEFAULT uuidv7() NOT NULL, 
    term_id UUID NOT NULL, 
    status TEXT DEFAULT 'Open' NOT NULL, 
    reason TEXT NOT NULL, 
    subject_id UUID, 
    block_id UUID, 
    session_type TEXT, 
    detail TEXT DEFAULT '' NOT NULL, 
    entry_id UUID, 
    resolved_at TIMESTAMP WITH TIME ZONE, 
    archived_at TIMESTAMP WITH TIME ZONE, 
    archived_request_id UUID, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    CONSTRAINT pk_schedule_exceptions PRIMARY KEY (id), 
    CONSTRAINT fk_schedule_exceptions_block_id_blocks FOREIGN KEY(block_id) REFERENCES blocks (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_exceptions_entry_id_schedule_entries FOREIGN KEY(entry_id) REFERENCES schedule_entries (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_exceptions_subject_id_subjects FOREIGN KEY(subject_id) REFERENCES subjects (id) ON DELETE RESTRICT, 
    CONSTRAINT fk_schedule_exceptions_term_id_academic_terms FOREIGN KEY(term_id) REFERENCES academic_terms (id) ON DELETE RESTRICT, 
    CONSTRAINT ck_schedule_exceptions_resolved_at CHECK ((status = 'Resolved') = (resolved_at IS NOT NULL)), 
    CONSTRAINT ck_schedule_exceptions_reason CHECK (reason IN ('No Room Available', 'No Qualified Teacher Available', 'Schedule Clash', 'No Curriculum', 'Subject Not Offered', 'Faculty Departure')), 
    CONSTRAINT ck_schedule_exceptions_status CHECK (status IN ('Open', 'Resolved')), 
    CONSTRAINT ck_schedule_exceptions_session_type CHECK (session_type IS NULL OR session_type IN ('lecture', 'lab'))
);

CREATE INDEX ix_schedule_exceptions_block_id ON schedule_exceptions (block_id);

CREATE INDEX ix_schedule_exceptions_entry_id ON schedule_exceptions (entry_id);

CREATE INDEX ix_schedule_exceptions_subject_id ON schedule_exceptions (subject_id);

CREATE INDEX ix_schedule_exceptions_term_id ON schedule_exceptions (term_id);

CREATE INDEX ix_schedule_exceptions_term_status ON schedule_exceptions (term_id, status);

INSERT INTO alembic_version (version_num) VALUES ('0001') RETURNING alembic_version.version_num;

COMMIT;

