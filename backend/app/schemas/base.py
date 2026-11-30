from datetime import UTC, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, PlainSerializer
from pydantic.alias_generators import to_camel


def iso(value: datetime) -> str:
    """Format like JS `toISOString()`: UTC, milliseconds, trailing Z."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return (
        value.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.") + f"{value.microsecond // 1000:03d}Z"
    )


UtcDateTime = Annotated[datetime, PlainSerializer(iso, return_type=str)]


class CamelModel(BaseModel):
    """Hub, schedule and problem DTOs: camelCase on the wire."""

    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, serialize_by_alias=True
    )


class SnakeModel(BaseModel):
    """Config rows: snake_case on the wire."""

    model_config = ConfigDict(populate_by_name=True)
