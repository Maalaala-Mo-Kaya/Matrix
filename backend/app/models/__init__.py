"""Import every model module so Base.metadata is complete (Alembic and tooling rely on it)."""

from app.models import academic, auth, faculty, reference, schedule
from app.models.base import Base

__all__ = ["Base", "academic", "auth", "faculty", "reference", "schedule"]
