"""Wire shapes of the bulk upload check and import (snake_case, like the other config DTOs)."""

import uuid
from typing import Literal

from app.schemas.base import SnakeModel

Severity = Literal["block", "review", "info"]


class Flag(SnakeModel):
    badge: str
    severity: Severity
    message: str
    # Column the flag points at, so the UI can mark the cell.
    field: str | None = None


class CheckedRow(SnakeModel):
    row_id: str
    values: dict[str, str]
    flags: list[Flag]
    # No blocking flag, and every review flag is reviewed (or the existing subject is used).
    ready: bool
    reviewed: bool
    use_existing: bool
    # Existing subject or teacher id the row matched, when any.
    match_id: uuid.UUID | None


class CheckResult(SnakeModel):
    rows: list[CheckedRow]
    can_save: bool


class ImportResult(SnakeModel):
    ok: Literal[True] = True
    summary: dict[str, int | str]
