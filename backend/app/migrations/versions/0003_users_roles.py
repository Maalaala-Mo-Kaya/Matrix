"""usernames, roles and permissions (ADR-M13)

`users` replaces the single `admin_account` row. `roles`, `permissions` and `role_permissions` are
configuration data. `security_questions`, `sessions` and `reset_tokens` gain `user_id`.

Data: the existing admin becomes user `admin` (role Admin, password and counters kept) and owns the
existing questions, sessions and reset tokens. Sessions, reset tokens and questions with no admin to own
them (not expected) are auth leftovers, not data, and are removed. The hidden `superadmin` user is NOT created
here (it needs a password): `python -m app.cli init-admin` creates it.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-04
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# (code, description)
PERMISSIONS = [
    ("schedule.view", "See schedules, the dashboard and problem reports"),
    ("config.view", "See configuration records"),
    ("config.write", "Add, edit, deactivate and delete configuration records"),
    ("schedule.generate", "Generate and finalize a schedule"),
    ("schedule.edit", "Change schedule slots by hand"),
    ("problems.resolve", "Resolve problem reports"),
    ("archives.export", "Browse archives and export files"),
    ("users.manage", "Manage users"),
    ("roles.manage", "Manage roles and their permissions"),
    ("logs.view", "See the activity and delete logs"),
]
# (name, description, permission codes)
_ALL = [c for c, _ in PERMISSIONS]
_STAFF = [c for c in _ALL if c not in ("users.manage", "roles.manage", "logs.view")]
ROLES = [
    ("SuperAdmin", "Everything, including users, roles and logs", _ALL),
    ("Admin", "All configuration and scheduling", _STAFF),
    (
        "Scheduler",
        "Generates and edits schedules and resolves problems; configuration is read-only",
        [
            "schedule.view",
            "config.view",
            "schedule.generate",
            "schedule.edit",
            "problems.resolve",
            "archives.export",
        ],
    ),
    ("Viewer", "Read-only", ["schedule.view", "config.view"]),
]
ARCH = "archived_at TIMESTAMP WITH TIME ZONE, archived_request_id UUID"


def _q(value: str) -> str:
    return value.replace("'", "''")


def upgrade() -> None:
    op.execute(
        f"""CREATE TABLE roles (
            id UUID DEFAULT uuidv7() NOT NULL,
            name TEXT NOT NULL,
            description TEXT DEFAULT '' NOT NULL,
            is_system BOOLEAN DEFAULT false NOT NULL,
            is_active BOOLEAN DEFAULT true NOT NULL,
            {ARCH},
            CONSTRAINT pk_roles PRIMARY KEY (id),
            CONSTRAINT ck_roles_name_not_empty CHECK (btrim(name) <> '')
        )"""
    )
    op.execute("CREATE UNIQUE INDEX uq_roles_name ON roles (lower(name)) WHERE archived_at IS NULL")
    op.execute(
        f"""CREATE TABLE permissions (
            id UUID DEFAULT uuidv7() NOT NULL,
            code TEXT NOT NULL,
            description TEXT DEFAULT '' NOT NULL,
            {ARCH},
            CONSTRAINT pk_permissions PRIMARY KEY (id),
            CONSTRAINT ck_permissions_code_format CHECK (code ~ '^[a-z]+\\.[a-z]+$')
        )"""
    )
    op.execute(
        "CREATE UNIQUE INDEX uq_permissions_code ON permissions (code) WHERE archived_at IS NULL"
    )
    op.execute(
        f"""CREATE TABLE role_permissions (
            id UUID DEFAULT uuidv7() NOT NULL,
            role_id UUID NOT NULL,
            permission_id UUID NOT NULL,
            {ARCH},
            CONSTRAINT pk_role_permissions PRIMARY KEY (id),
            CONSTRAINT fk_role_permissions_role_id_roles
                FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
            CONSTRAINT fk_role_permissions_permission_id_permissions
                FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE RESTRICT
        )"""
    )
    op.execute(
        "CREATE UNIQUE INDEX uq_role_permissions_pair ON role_permissions (role_id, permission_id) "
        "WHERE archived_at IS NULL"
    )

    # Seed permissions, roles and grants (idempotent on the live natural keys).
    for code, description in PERMISSIONS:
        op.execute(
            f"INSERT INTO permissions (code, description) SELECT '{code}', '{_q(description)}' "
            f"WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = '{code}' "
            "AND archived_at IS NULL)"
        )
    for name, description, codes in ROLES:
        op.execute(
            f"INSERT INTO roles (name, description, is_system) "
            f"SELECT '{name}', '{_q(description)}', true "
            f"WHERE NOT EXISTS (SELECT 1 FROM roles WHERE lower(name) = lower('{name}') "
            "AND archived_at IS NULL)"
        )
        for code in codes:
            op.execute(
                "INSERT INTO role_permissions (role_id, permission_id) "
                "SELECT r.id, p.id FROM roles r, permissions p "
                f"WHERE lower(r.name) = lower('{name}') AND r.archived_at IS NULL "
                f"AND p.code = '{code}' AND p.archived_at IS NULL "
                "AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.role_id = r.id "
                "AND x.permission_id = p.id AND x.archived_at IS NULL)"
            )

    op.execute(
        f"""CREATE TABLE users (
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
            {ARCH},
            CONSTRAINT pk_users PRIMARY KEY (id),
            CONSTRAINT fk_users_role_id_roles
                FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
            CONSTRAINT ck_users_username_format CHECK (username ~ '^[A-Za-z0-9._-]{{3,32}}$'),
            CONSTRAINT ck_users_login_failures CHECK (login_failures >= 0),
            CONSTRAINT ck_users_recovery_attempts CHECK (recovery_attempts >= 0),
            CONSTRAINT ck_users_theme CHECK (theme IS NULL OR theme IN ('system', 'light', 'dark'))
        )"""
    )
    op.execute(
        "CREATE UNIQUE INDEX uq_users_username ON users (lower(username)) WHERE archived_at IS NULL"
    )
    op.execute("CREATE INDEX ix_users_role_id ON users (role_id)")

    # The existing admin becomes the user `admin` with the Admin role.
    op.execute(
        "INSERT INTO users (username, display_name, role_id, password_hash, theme, "
        "recovery_attempts, recovery_locked_until, login_failures, login_blocked_until, "
        "password_changed_at) "
        "SELECT 'admin', 'Administrator', "
        "(SELECT id FROM roles WHERE lower(name) = 'admin' AND archived_at IS NULL), "
        "a.password_hash, a.theme, a.recovery_attempts, a.recovery_locked_until, "
        "a.login_failures, a.login_blocked_until, a.password_changed_at "
        "FROM admin_account a WHERE a.id = 1"
    )

    # Owner columns: nullable first, back-filled with the admin, then NOT NULL.
    for table in ("security_questions", "sessions", "reset_tokens"):
        op.execute(f"ALTER TABLE {table} ADD COLUMN user_id UUID")
        op.execute(
            f"UPDATE {table} SET user_id = "
            "(SELECT id FROM users WHERE lower(username) = 'admin' AND archived_at IS NULL)"
        )
    # Auth tokens with no admin to own them are not data (sessions/tokens expire anyway).
    op.execute("DELETE FROM sessions WHERE user_id IS NULL")
    op.execute("DELETE FROM reset_tokens WHERE user_id IS NULL")
    # Questions are set by the admin, so one without an admin cannot really exist.
    op.execute("DELETE FROM security_questions WHERE user_id IS NULL")
    op.execute("ALTER TABLE security_questions ALTER COLUMN user_id SET NOT NULL")
    op.execute("ALTER TABLE sessions ALTER COLUMN user_id SET NOT NULL")
    op.execute("ALTER TABLE reset_tokens ALTER COLUMN user_id SET NOT NULL")
    for table in ("security_questions", "sessions", "reset_tokens"):
        op.execute(
            f"ALTER TABLE {table} ADD CONSTRAINT fk_{table}_user_id_users "
            "FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT"
        )
        op.execute(f"CREATE INDEX ix_{table}_user_id ON {table} (user_id)")
    # Questions are per user: the live position is unique per user, not globally.
    op.execute("DROP INDEX uq_security_questions_position")
    op.execute(
        "CREATE UNIQUE INDEX uq_security_questions_position "
        "ON security_questions (user_id, position) WHERE archived_at IS NULL"
    )

    # Safety net before the old table goes away: the copy must have happened.
    op.execute(
        """DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM admin_account)
               AND NOT EXISTS (SELECT 1 FROM users WHERE lower(username) = 'admin') THEN
                RAISE EXCEPTION 'admin_account was not copied to users';
            END IF;
        END $$"""
    )
    op.execute("DROP TABLE admin_account")


def downgrade() -> None:
    # Development only: restores the single-admin shape from the user named `admin`.
    op.execute(
        """CREATE TABLE admin_account (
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
            CONSTRAINT ck_admin_account_theme
                CHECK (theme IS NULL OR theme IN ('system', 'light', 'dark'))
        )"""
    )
    op.execute(
        "INSERT INTO admin_account (id, password_hash, theme, recovery_attempts, "
        "recovery_locked_until, login_failures, login_blocked_until, password_changed_at) "
        "SELECT 1, password_hash, theme, recovery_attempts, recovery_locked_until, "
        "login_failures, login_blocked_until, password_changed_at FROM users "
        "WHERE lower(username) = 'admin' AND archived_at IS NULL"
    )
    op.execute("DROP INDEX uq_security_questions_position")
    # Other users' questions cannot be kept in the single-admin shape.
    op.execute(
        "UPDATE security_questions SET archived_at = COALESCE(archived_at, now()) "
        "WHERE user_id NOT IN (SELECT id FROM users WHERE lower(username) = 'admin')"
    )
    op.execute(
        "CREATE UNIQUE INDEX uq_security_questions_position "
        "ON security_questions (position) WHERE archived_at IS NULL"
    )
    for table in ("security_questions", "sessions", "reset_tokens"):
        op.execute(f"DROP INDEX ix_{table}_user_id")
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT fk_{table}_user_id_users")
        op.execute(f"ALTER TABLE {table} DROP COLUMN user_id")
    op.execute("DROP TABLE users")
    op.execute("DROP TABLE role_permissions")
    op.execute("DROP TABLE permissions")
    op.execute("DROP TABLE roles")
