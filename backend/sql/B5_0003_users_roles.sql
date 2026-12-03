BEGIN;

-- Running upgrade 0002 -> 0003

CREATE TABLE roles (
            id UUID DEFAULT uuidv7() NOT NULL,
            name TEXT NOT NULL,
            description TEXT DEFAULT '' NOT NULL,
            is_system BOOLEAN DEFAULT false NOT NULL,
            is_active BOOLEAN DEFAULT true NOT NULL,
            archived_at TIMESTAMP WITH TIME ZONE, archived_request_id UUID,
            CONSTRAINT pk_roles PRIMARY KEY (id),
            CONSTRAINT ck_roles_name_not_empty CHECK (btrim(name) <> '')
        );

CREATE UNIQUE INDEX uq_roles_name ON roles (lower(name)) WHERE archived_at IS NULL;

CREATE TABLE permissions (
            id UUID DEFAULT uuidv7() NOT NULL,
            code TEXT NOT NULL,
            description TEXT DEFAULT '' NOT NULL,
            archived_at TIMESTAMP WITH TIME ZONE, archived_request_id UUID,
            CONSTRAINT pk_permissions PRIMARY KEY (id),
            CONSTRAINT ck_permissions_code_format CHECK (code ~ '^[a-z]+\.[a-z]+$')
        );

CREATE UNIQUE INDEX uq_permissions_code ON permissions (code) WHERE archived_at IS NULL;

CREATE TABLE role_permissions (
            id UUID DEFAULT uuidv7() NOT NULL,
            role_id UUID NOT NULL,
            permission_id UUID NOT NULL,
            archived_at TIMESTAMP WITH TIME ZONE, archived_request_id UUID,
            CONSTRAINT pk_role_permissions PRIMARY KEY (id),
            CONSTRAINT fk_role_permissions_role_id_roles
                FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
            CONSTRAINT fk_role_permissions_permission_id_permissions
                FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE RESTRICT
        );

CREATE UNIQUE INDEX uq_role_permissions_pair ON role_permissions (role_id, permission_id) WHERE archived_at IS NULL;

INSERT INTO permissions (code, description) SELECT 'schedule.view', 'See schedules, the dashboard and problem reports' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'schedule.view' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'config.view', 'See configuration records' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'config.view' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'config.write', 'Add, edit, deactivate and delete configuration records' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'config.write' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'schedule.generate', 'Generate and finalize a schedule' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'schedule.generate' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'schedule.edit', 'Change schedule slots by hand' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'schedule.edit' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'problems.resolve', 'Resolve problem reports' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'problems.resolve' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'archives.export', 'Browse archives and export files' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'archives.export' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'users.manage', 'Manage users' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'users.manage' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'roles.manage', 'Manage roles and their permissions' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'roles.manage' AND archived_at IS NULL);

INSERT INTO permissions (code, description) SELECT 'logs.view', 'See the activity and delete logs' WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'logs.view' AND archived_at IS NULL);

INSERT INTO roles (name, description, is_system) SELECT 'SuperAdmin', 'Everything, including users, roles and logs', true WHERE NOT EXISTS (SELECT 1 FROM roles WHERE lower(name) = lower('SuperAdmin') AND archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'schedule.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'config.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'config.write' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'schedule.generate' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'schedule.edit' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'problems.resolve' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'archives.export' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'users.manage' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'roles.manage' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('SuperAdmin') AND r.archived_at IS NULL AND p.code = 'logs.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO roles (name, description, is_system) SELECT 'Admin', 'All configuration and scheduling', true WHERE NOT EXISTS (SELECT 1 FROM roles WHERE lower(name) = lower('Admin') AND archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'schedule.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'config.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'config.write' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'schedule.generate' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'schedule.edit' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'problems.resolve' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Admin') AND r.archived_at IS NULL AND p.code = 'archives.export' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO roles (name, description, is_system) SELECT 'Scheduler', 'Generates and edits schedules and resolves problems; configuration is read-only', true WHERE NOT EXISTS (SELECT 1 FROM roles WHERE lower(name) = lower('Scheduler') AND archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Scheduler') AND r.archived_at IS NULL AND p.code = 'schedule.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Scheduler') AND r.archived_at IS NULL AND p.code = 'config.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Scheduler') AND r.archived_at IS NULL AND p.code = 'schedule.generate' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Scheduler') AND r.archived_at IS NULL AND p.code = 'schedule.edit' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Scheduler') AND r.archived_at IS NULL AND p.code = 'problems.resolve' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Scheduler') AND r.archived_at IS NULL AND p.code = 'archives.export' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO roles (name, description, is_system) SELECT 'Viewer', 'Read-only', true WHERE NOT EXISTS (SELECT 1 FROM roles WHERE lower(name) = lower('Viewer') AND archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Viewer') AND r.archived_at IS NULL AND p.code = 'schedule.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

INSERT INTO role_permissions (role_id, permission_id) SELECT r.id, p.id FROM roles r, permissions p WHERE lower(r.name) = lower('Viewer') AND r.archived_at IS NULL AND p.code = 'config.view' AND p.archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id AND x.archived_at IS NULL);

CREATE TABLE users (
            id UUID DEFAULT uuidv7() NOT NULL,
            username TEXT NOT NULL,
            display_name TEXT DEFAULT '' NOT NULL,
            role_id UUID NOT NULL,
            password_hash TEXT NOT NULL,
            theme TEXT,
            recovery_attempts SMALLINT DEFAULT 0 NOT NULL,
            recovery_locked_until TIMESTAMP WITH TIME ZONE,
            login_failures SMALLINT DEFAULT 0 NOT NULL,
            login_blocked_until TIMESTAMP WITH TIME ZONE,
            password_changed_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
            is_active BOOLEAN DEFAULT true NOT NULL,
            is_hidden BOOLEAN DEFAULT false NOT NULL,
            archived_at TIMESTAMP WITH TIME ZONE, archived_request_id UUID,
            CONSTRAINT pk_users PRIMARY KEY (id),
            CONSTRAINT fk_users_role_id_roles
                FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
            CONSTRAINT ck_users_username_format CHECK (username ~ '^[A-Za-z0-9._-]{3,32}$'),
            CONSTRAINT ck_users_login_failures CHECK (login_failures >= 0),
            CONSTRAINT ck_users_recovery_attempts CHECK (recovery_attempts >= 0),
            CONSTRAINT ck_users_theme CHECK (theme IS NULL OR theme IN ('system', 'light', 'dark'))
        );

CREATE UNIQUE INDEX uq_users_username ON users (lower(username)) WHERE archived_at IS NULL;

CREATE INDEX ix_users_role_id ON users (role_id);

INSERT INTO users (username, display_name, role_id, password_hash, theme, recovery_attempts, recovery_locked_until, login_failures, login_blocked_until, password_changed_at) SELECT 'admin', 'Administrator', (SELECT id FROM roles WHERE lower(name) = 'admin' AND archived_at IS NULL), a.password_hash, a.theme, a.recovery_attempts, a.recovery_locked_until, a.login_failures, a.login_blocked_until, a.password_changed_at FROM admin_account a WHERE a.id = 1;

ALTER TABLE security_questions ADD COLUMN user_id UUID;

UPDATE security_questions SET user_id = (SELECT id FROM users WHERE lower(username) = 'admin' AND archived_at IS NULL);

ALTER TABLE sessions ADD COLUMN user_id UUID;

UPDATE sessions SET user_id = (SELECT id FROM users WHERE lower(username) = 'admin' AND archived_at IS NULL);

ALTER TABLE reset_tokens ADD COLUMN user_id UUID;

UPDATE reset_tokens SET user_id = (SELECT id FROM users WHERE lower(username) = 'admin' AND archived_at IS NULL);

DELETE FROM sessions WHERE user_id IS NULL;

DELETE FROM reset_tokens WHERE user_id IS NULL;

DELETE FROM security_questions WHERE user_id IS NULL;

ALTER TABLE security_questions ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE sessions ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE reset_tokens ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE security_questions ADD CONSTRAINT fk_security_questions_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;

CREATE INDEX ix_security_questions_user_id ON security_questions (user_id);

ALTER TABLE sessions ADD CONSTRAINT fk_sessions_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;

CREATE INDEX ix_sessions_user_id ON sessions (user_id);

ALTER TABLE reset_tokens ADD CONSTRAINT fk_reset_tokens_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;

CREATE INDEX ix_reset_tokens_user_id ON reset_tokens (user_id);

DROP INDEX uq_security_questions_position;

CREATE UNIQUE INDEX uq_security_questions_position ON security_questions (user_id, position) WHERE archived_at IS NULL;

DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM admin_account)
               AND NOT EXISTS (SELECT 1 FROM users WHERE lower(username) = 'admin') THEN
                RAISE EXCEPTION 'admin_account was not copied to users';
            END IF;
        END $$;

DROP TABLE admin_account;

UPDATE alembic_version SET version_num='0003' WHERE alembic_version.version_num = '0002';

COMMIT;

