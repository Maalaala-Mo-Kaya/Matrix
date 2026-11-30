import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Index, SmallInteger, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import LIVE, ArchiveMixin, Base, fk, uuid_pk


class AdminAccount(Base):
    """Single row (id = 1). Password is an argon2id hash."""

    __tablename__ = "admin_account"
    __table_args__ = (
        CheckConstraint("id = 1", name="single_row"),
        CheckConstraint("theme IS NULL OR theme IN ('system', 'light', 'dark')", name="theme"),
        CheckConstraint("recovery_attempts >= 0", name="recovery_attempts"),
        CheckConstraint("login_failures >= 0", name="login_failures"),
    )

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, server_default=text("1"))
    password_hash: Mapped[str] = mapped_column(Text)
    theme: Mapped[str | None] = mapped_column(Text)
    recovery_attempts: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    recovery_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    login_failures: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    login_blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    password_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class SecurityQuestion(ArchiveMixin, Base):
    __tablename__ = "security_questions"
    __table_args__ = (
        CheckConstraint("text <> ''", name="text_not_empty"),
        CheckConstraint("position >= 1", name="position"),
        Index("uq_security_questions_position", "position", unique=True, postgresql_where=LIVE),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    position: Mapped[int] = mapped_column(SmallInteger)
    text: Mapped[str] = mapped_column(Text)
    answer_hash: Mapped[str] = mapped_column(Text)


class Session(Base):
    """Server-side session. Only the SHA-256 of the cookie token is stored."""

    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(Text, primary_key=True)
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
