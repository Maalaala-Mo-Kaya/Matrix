import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, MetaData, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# Stable constraint names so migrations never depend on the database's own naming.
NAMING_CONVENTION = {
    "pk": "pk_%(table_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ix": "ix_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


LIVE = text("archived_at IS NULL")
"""Predicate for partial unique indexes: uniqueness only applies to live rows (ADR-M07)."""


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(primary_key=True, default=uuid.uuid7, server_default=text("uuidv7()"))


def fk(target: str, *, nullable: bool = False) -> Mapped[uuid.UUID]:
    """Foreign key to `<table>.id`, ON DELETE RESTRICT, indexed."""
    return mapped_column(ForeignKey(target, ondelete="RESTRICT"), nullable=nullable, index=True)


class ArchiveMixin:
    """Rows are archived, never deleted (ADR-M07)."""

    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    archived_request_id: Mapped[uuid.UUID | None] = mapped_column()


class CreatedMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
