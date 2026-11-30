from typing import Literal

from app.schemas.base import CamelModel

PlacementStatus = Literal["placed", "released", "archived", "waiting"]


class PlacementSummary(CamelModel):
    """What one TESDA batch placement did (the mock's PlacementSummary)."""

    status: PlacementStatus
    batch_id: str
    placed_classes: int = 0
    moved_slots: int = 0
    problems: int = 0
    cleared_slots: int = 0


class DepartOut(CamelModel):
    vacated: int
    regenerate: bool
