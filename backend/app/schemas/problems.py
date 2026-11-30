from typing import Literal

from app.schemas.base import CamelModel, SnakeModel, UtcDateTime
from app.schemas.hub import TermDto
from app.schemas.schedule import Day, SessionType

ProblemFix = Literal["auto", "manual", "setup"]


class ProblemSlotDto(CamelModel):
    day: Day
    start: str
    end: str
    room_name: str | None


class ProblemItemDto(CamelModel):
    id: str
    reason: str
    detail: str
    created_at: UtcDateTime | None
    subject_id: str | None
    subject_code: str | None
    subject_title: str | None
    session_type: SessionType | None
    block_id: str | None
    block_name: str | None
    entry_id: str | None
    slot: ProblemSlotDto | None
    fix: ProblemFix


class ProblemsViewDto(CamelModel):
    term: TermDto | None
    has_schedule: bool
    finalized_at: UtcDateTime | None
    items: list[ProblemItemDto]
    unassigned_slots: int


class TeacherOptionDto(CamelModel):
    id: str
    name: str
    department_name: str | None
    qualified: bool
    load: float
    max_units: float


class RoomOptionDto(CamelModel):
    id: str
    name: str
    capacity: int
    type_name: str
    type_matches: bool


class ResolveDefaultsDto(CamelModel):
    days: list[Day]
    start: str
    end: str
    room_id: str
    faculty_id: str


class JoinableDto(CamelModel):
    entry_id: str
    label: str


class ResolveOptionsDto(CamelModel):
    kind: Literal["exception", "entry"]
    target_id: str
    label: str
    subject_code: str
    session_type: SessionType
    headcount: int
    units: float
    multi_day: bool
    defaults: ResolveDefaultsDto
    teachers: list[TeacherOptionDto]
    rooms: list[RoomOptionDto]
    joinable: list[JoinableDto]


class AssignIn(SnakeModel):
    exception_id: str | None = None
    entry_id: str | None = None
    mode: str = "place"
    days: list[str] | None = None
    start: str | None = None
    end: str | None = None
    room_id: str | None = None
    faculty_id: str | None = None
    join_entry_id: str | None = None
    confirm_override: bool = False


class AssignOut(CamelModel):
    ok: bool = True
    overridden: bool
    resolved: int


class AutoFillOut(CamelModel):
    ok: bool = True
    filled_slots: int
    filled_classes: int
    still_open: int


class FinalizeIn(SnakeModel):
    confirm_open: bool = False


class FinalizeOut(CamelModel):
    ok: bool = True
    finalized_at: UtcDateTime
    open: int
