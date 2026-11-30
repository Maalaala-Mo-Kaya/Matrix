import asyncio
from logging.config import fileConfig

from alembic import context
from pydantic import ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.models.base import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata

# Only used to render SQL offline (`--sql`) with no DATABASE_URL. No connection is made.
OFFLINE_FALLBACK_URL = "postgresql+asyncpg://x@127.0.0.1/matrix"


class _UrlSettings(BaseSettings):
    # Read on its own so offline SQL generation never needs the full app Settings.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str


def _database_url() -> str:
    try:
        return _UrlSettings().database_url  # pyright: ignore[reportCallIssue]
    except ValidationError:
        if context.is_offline_mode():
            return OFFLINE_FALLBACK_URL
        raise


def run_migrations_offline() -> None:
    context.configure(
        url=_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def _do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    engine = create_async_engine(_database_url())
    async with engine.connect() as connection:
        await connection.run_sync(_do_run_migrations)
    await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
