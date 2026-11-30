BEGIN;

-- Running downgrade 0002 -> 0001

DELETE FROM programs WHERE name = 'SHS';

DELETE FROM programs WHERE name = 'College';

DELETE FROM programs WHERE name = 'TESDA';

DELETE FROM unit_rules WHERE unit_type = 'lecture';

DELETE FROM unit_rules WHERE unit_type = 'lab';

DELETE FROM semester_types WHERE name = '1st Semester' AND code = '1';

DELETE FROM semester_types WHERE name = '2nd Semester' AND code = '2';

DELETE FROM semester_types WHERE name = 'Summer' AND code = 'S';

UPDATE alembic_version SET version_num='0001' WHERE alembic_version.version_num = '0002';

-- Running downgrade 0001 -> 

DROP TABLE schedule_exceptions;

DROP TABLE schedule_entries;

DROP TABLE curriculum;

DROP TABLE tesda_batches;

DROP TABLE subject_teacher_priority;

DROP TABLE subject_semesters;

DROP TABLE room_priority_rules;

DROP TABLE faculty_time_windows;

DROP TABLE faculty_subjects;

DROP TABLE faculty_levels;

DROP TABLE curriculum_versions;

DROP TABLE blocks;

DROP TABLE app_state;

DROP TABLE subjects;

DROP TABLE rooms;

DROP TABLE faculties;

DROP TABLE courses;

DROP TABLE academic_terms;

DROP TABLE unit_rules;

DROP TABLE time_shifts;

DROP TABLE sessions;

DROP TABLE semester_types;

DROP TABLE security_questions;

DROP TABLE room_types;

DROP TABLE reset_tokens;

DROP TABLE programs;

DROP TABLE employment_types;

DROP TABLE departments;

DROP TABLE buildings;

DROP TABLE admin_account;

DELETE FROM alembic_version WHERE alembic_version.version_num = '0001';

COMMIT;

