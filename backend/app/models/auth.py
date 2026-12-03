import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Index, SmallInteger, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import LIVE, ArchiveMixin, Base, fk, uuid_pk


class Role(ArchiveMixin, Base):
    """A named set of permissions. Configuration data (ADR-M13)."""

    __tablename__ = "roles"
    __table_args__ = (
        CheckConstraint("btrim(name) <> ''", name="name_not_empty"),
        Index("uq_roles_name", text("lower(name)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, server_default=text("''"))
    is_system: Mapped[bool] = mapped_column(server_default=text("false"))
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))


class Permission(ArchiveMixin, Base):
    """One thing a role may do, coded `area.action`."""

    __tablename__ = "permissions"
    __table_args__ = (
        CheckConstraint(r"code ~ '^[a-z]+\.[a-z]+$'", name="code_format"),
        Index("uq_permissions_code", "code", unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    code: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, server_default=text("''"))


class RolePermission(ArchiveMixin, Base):
    __tablename__ = "role_permissions"
    __table_args__ = (
        Index(
            "uq_role_permissions_pair",
            "role_id",
            "permission_id",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    role_id: Mapped[uuid.UUID] = fk("roles.id")
    permission_id: Mapped[uuid.UUID] = fk("permissions.id")


class User(ArchiveMixin, Base):
    """A person who signs in. Password is an argon2id hash. Replaces `admin_account`."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("username ~ '^[A-Za-z0-9._-]{3,32}$'", name="username_format"),
        CheckConstraint("theme IS NULL OR theme IN ('system', 'light', 'dark')", name="theme"),
        CheckConstraint("recovery_attempts >= 0", name="recovery_attempts"),
        CheckConstraint("login_failures >= 0", name="login_failures"),
        Index("uq_users_username", text("lower(username)"), unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    username: Mapped[str] = mapped_column(Text)
    display_name: Mapped[str] = mapped_column(Text, server_default=text("''"))
    role_id: Mapped[uuid.UUID] = fk("roles.id")
    password_hash: Mapped[str] = mapped_column(Text)
    theme: Mapped[str | None] = mapped_column(Text)
    recovery_attempts: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    recovery_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    login_failures: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    login_blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    password_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))
    is_hidden: Mapped[bool] = mapped_column(server_default=text("false"))


class SecurityQuestion(ArchiveMixin, Base):
    __tablename__ = "security_questions"
    __table_args__ = (
        CheckConstraint("text <> ''", name="text_not_empty"),
        CheckConstraint("position >= 1", name="position"),
        Index(
            "uq_security_questions_position",
            "user_id",
            "position",
            unique=True,
            postgresql_where=LIVE,
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    position: Mapped[int] = mapped_column(SmallInteger)
    text: Mapped[str] = mapped_column(Text)
    answer_hash: Mapped[str] = mapped_column(Text)


class Session(Base):
    """Server-side session. Only the SHA-256 of the cookie token is stored."""

    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[uuid.UUID] = fk("users.id")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ResetToken(Base):
    __tablename__ = "reset_tokens"

    token_hash: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[uuid.UUID] = fk("users.id")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AppState(Base):
    """Single row (id = 1): the global term-bar selection."""

    __tablename__ = "app_state"
    __table_args__ = (CheckConstraint("id = 1", name="single_row"),)

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, server_default=text("1"))
    workspace_term_id: Mapped[uuid.UUID | None] = fk("academic_terms.id", nullable=True)
