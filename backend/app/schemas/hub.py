import uuid
from typing import Literal

from pydantic import Field

from app.schemas.base import CamelModel


class TermDto(CamelModel):
    id: uuid.UUID
    academic_year: str
    semester_type_id: uuid.UUID
    semester_name: str
    semester_code: str
    is_archived: bool
    label: str


class TermListDto(CamelModel):
    terms: list[TermDto]
    workspace_term_id: uuid.UUID | None


class WorkspaceTermDto(TermListDto):
    archived_count: int


class WorkspaceTermIn(CamelModel):
    term_id: str = Field(min_length=1)


class KpiCounts(CamelModel):
    faculties: int
    buildings: int
    subjects: int
    rooms: int
    programs: int
    departments: int
    courses: int
    blocks: int


class BlocksPerCourse(CamelModel):
    course_id: uuid.UUID
    code: str
    name: str
    program_name: str
    count: int


class SetupCheck(CamelModel):
    key: Literal[
        "term", "buildings", "rooms", "departments", "blocks", "subjects", "curriculum", "faculties"
    ]
    label: str
    ok: bool
    detail: str
    warning: bool


class ScheduleSummary(CamelModel):
    term_id: uuid.UUID | None
    slot_count: int
    open_exceptions: int


class DashboardSummaryDto(CamelModel):
    counts: KpiCounts
    active_counts: KpiCounts
    blocks_per_course: list[BlocksPerCourse]
    setup: list[SetupCheck]
    schedule: ScheduleSummary
