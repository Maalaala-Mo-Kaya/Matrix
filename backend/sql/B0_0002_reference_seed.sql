BEGIN;

-- Running upgrade 0001 -> 0002

INSERT INTO semester_types (name, code, sort_order, aliases) SELECT '1st Semester', '1', 1, 'FIRST, 1ST, FIRST SEMESTER' WHERE NOT EXISTS (SELECT 1 FROM semester_types WHERE lower(name) = lower('1st Semester') AND archived_at IS NULL);

INSERT INTO semester_types (name, code, sort_order, aliases) SELECT '2nd Semester', '2', 2, 'SECOND, 2ND, SECOND SEMESTER' WHERE NOT EXISTS (SELECT 1 FROM semester_types WHERE lower(name) = lower('2nd Semester') AND archived_at IS NULL);

INSERT INTO semester_types (name, code, sort_order, aliases) SELECT 'Summer', 'S', 3, 'SUMMER, MIDYEAR' WHERE NOT EXISTS (SELECT 1 FROM semester_types WHERE lower(name) = lower('Summer') AND archived_at IS NULL);

INSERT INTO unit_rules (unit_type, hours_per_unit) SELECT 'lecture', 1 WHERE NOT EXISTS (SELECT 1 FROM unit_rules WHERE unit_type = 'lecture');

INSERT INTO unit_rules (unit_type, hours_per_unit) SELECT 'lab', 3 WHERE NOT EXISTS (SELECT 1 FROM unit_rules WHERE unit_type = 'lab');

INSERT INTO programs (name, min_year, max_year) SELECT 'SHS', 11, 12 WHERE NOT EXISTS (SELECT 1 FROM programs WHERE lower(name) = lower('SHS') AND archived_at IS NULL);

INSERT INTO programs (name, min_year, max_year) SELECT 'College', 1, 4 WHERE NOT EXISTS (SELECT 1 FROM programs WHERE lower(name) = lower('College') AND archived_at IS NULL);

INSERT INTO programs (name, min_year, max_year) SELECT 'TESDA', 1, 3 WHERE NOT EXISTS (SELECT 1 FROM programs WHERE lower(name) = lower('TESDA') AND archived_at IS NULL);

UPDATE alembic_version SET version_num='0002' WHERE alembic_version.version_num = '0001';

COMMIT;

