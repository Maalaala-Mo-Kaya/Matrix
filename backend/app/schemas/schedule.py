import uuid
from typing import Literal

from app.schemas.base import CamelModel, SnakeModel, UtcDateTime
from app.schemas.hub import SetupCheck, TermDto

Day = Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
SessionType = Literal["lecture", "lab"]


class ScheduleSlotDto(CamelModel):
    id: uuid.UUID
    subject_id: uuid.UUID
    subject_code: str
    subject_title: str
    session_type: SessionType
    units: float
    block_id: uuid.UUID
    block_name: str
    course_code: str
    year_level: int
    room_id: uuid.UUID | None
    room_name: str | None
    building_name: str | None
    faculty_id: uuid.UUID | None
    faculty_name: str | None
    day: Day
    start: str
    end: str
    merged_group_id: uuid.UUID | None
    merged_with: list[str]
    is_borrowed: bool
    standby_room_name: str | None
    is_locked: bool


class ReasonCount(CamelModel):
    reason: str
    count: int


class ScheduleViewDto(CamelModel):
    term: TermDto | None
    slots: list[ScheduleSlotDto]
    generated_at: UtcDateTime | None
    finalized_at: UtcDateTime | None
    open_exceptions: int
    exceptions_by_reason: list[ReasonCount]


class PrerequisitesDto(CamelModel):
    missing: list[SetupCheck]


class DepartmentShortageDto(CamelModel):
    department: str
    units: float


class SubjectWithoutTeacherDto(CamelModel):
    code: str
    title: str
    classes: int
    units: float


class BlockHoursDto(CamelModel):
    block: str
    class_hours: float
    window_hours: float
    window: str
    level: Literal["over", "full"]


class CapacityDto(CamelModel):
    """Capacity check before Generate (flowchart 18, D3.3a)."""

    demand_units: float
    capacity_units: float
    coverable_units: float
    short_units: float
    departments: list[DepartmentShortageDto]
    no_teacher: list[SubjectWithoutTeacherDto]
    blocks: list[BlockHoursDto]


class GenerateIn(SnakeModel):
    confirm_overwrite: bool = False


class GenerateSummaryDto(CamelModel):
    slot_count: int
    locked_kept: int
    placed_classes: int
    new_exceptions: int
    open_exceptions: int
    duration_ms: int


class GenerateOut(CamelModel):
    ok: bool = True
    summary: GenerateSummaryDto


class ValidateDto(CamelModel):
    ok: bool
    violations: list[str]


class TermScheduleSummaryDto(CamelModel):
    term: TermDto
    slot_count: int
    open_exceptions: int
    generated_at: UtcDateTime | None
    finalized_at: UtcDateTime | None


class TermSummariesDto(CamelModel):
    terms: list[TermScheduleSummaryDto]
