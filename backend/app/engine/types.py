"""Row shapes of the SchoolData JSON, as TypedDicts."""

from typing import Literal, NotRequired, TypedDict

Day = Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
DAYS: tuple[Day, ...] = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

SessionType = Literal["lecture", "lab"]

ExceptionReason = Literal[
    "No Room Available",
    "No Qualified Teacher Available",
    "Schedule Clash",
    "No Curriculum",
    "Subject Not Offered",
    "Faculty Departure",
]
EXCEPTION_REASONS: tuple[ExceptionReason, ...] = (
    "No Room Available",
    "No Qualified Teacher Available",
    "Schedule Clash",
    "No Curriculum",
    "Subject Not Offered",
    "Faculty Departure",
)


class DepartmentRow(TypedDict):
    id: str
    name: str
    is_active: bool


class TimeShiftRow(TypedDict):
    id: str
    name: str
    start_time: str
    end_time: str


class RoomPriorityRuleRow(TypedDict):
    id: str
    room_id: str
    department_id: str
    day: Day
    start_time: str
    end_time: str


class UnitRuleRow(TypedDict):
    unit_type: SessionType
    hours_per_unit: float


class CurriculumVersionRow(TypedDict):
    id: str
    course_id: str
    effective_year: int


class TeacherPriorityRow(TypedDict):
    subject_id: str
    faculty_id: str
    rank: int


class TesdaBatchRow(TypedDict):
    id: str
    term_id: str
    course_id: str
    year_level: int
    start_date: str | None
    end_date: str | None


class TimeWindow(TypedDict):
    day: Day
    start: str
    end: str


class TermRow(TypedDict):
    id: str
    academic_year: str
    semester_type_id: str
    is_archived: bool
    finalized_at: NotRequired[str | None]


class ProgramRow(TypedDict):
    id: str
    name: str
    min_year: int
    max_year: int


class CourseRow(TypedDict):
    id: str
    code: str
    name: str
    department_id: str
    program_id: str
    is_active: bool


class BlockRow(TypedDict):
    id: str
    course_id: str
    year_level: int
    semester_type_id: str
    letter: str
    name: str
    headcount: int | None
    merge_eligible: bool
    time_shift_id: str | None
    custom_start: str | None
    custom_end: str | None
    is_active: bool


class RoomRow(TypedDict):
    id: str
    building_id: str
    name: str
    room_type_id: str
    capacity: int
    is_active: bool


class SubjectRow(TypedDict):
    id: str
    code: str
    title: str
    lecture_units: float
    lab_units: float
    all_semesters: bool
    semester_type_ids: list[str]
    lecture_room_type_id: str | None
    lab_room_type_id: str | None
    lecture_sessions: int | None
    lab_sessions: int | None
    department_id: str | None
    is_active: bool


class CurriculumRow(TypedDict):
    id: str
    version_id: str
    course_id: str
    subject_id: str
    year_level: int
    semester_type_id: str


class EmploymentTypeRow(TypedDict):
    id: str
    name: str
    min_units: float
    max_units: float


class FacultyRow(TypedDict):
    id: str
    name: str
    department_id: str | None
    employment_type_id: str | None
    levels_taught: list[str]
    can_teach_all: bool
    subject_ids: list[str]
    time_windows: list[TimeWindow]
    is_active: bool


class ScheduleEntryRow(TypedDict):
    id: str
    term_id: str
    subject_id: str
    block_id: str
    room_id: str | None
    faculty_id: str | None
    session_type: SessionType
    day: Day
    start_time: str
    end_time: str
    merged_group_id: str | None
    is_borrowed: bool
    standby_room_id: str | None
    is_manual_override: bool
    batch_id: str | None
    created_at: str


class ScheduleExceptionRow(TypedDict):
    id: str
    term_id: str
    status: Literal["Open", "Resolved"]
    reason: str
    subject_id: str | None
    block_id: str | None
    session_type: NotRequired[SessionType | None]
    detail: NotRequired[str]
    created_at: NotRequired[str]
    entry_id: NotRequired[str | None]
    resolved_at: NotRequired[str | None]


class SchoolData(TypedDict):
    """The tables the engine and validator read (SchoolData has a few more)."""

    academic_terms: list[TermRow]
    departments: NotRequired[list[DepartmentRow]]
    programs: list[ProgramRow]
    courses: list[CourseRow]
    blocks: list[BlockRow]
    time_shifts: list[TimeShiftRow]
    rooms: list[RoomRow]
    room_priority_rules: list[RoomPriorityRuleRow]
    subjects: list[SubjectRow]
    unit_rules: list[UnitRuleRow]
    subject_teacher_priority: list[TeacherPriorityRow]
    curriculum_versions: list[CurriculumVersionRow]
    curriculum: list[CurriculumRow]
    employment_types: list[EmploymentTypeRow]
    faculties: list[FacultyRow]
    tesda_batches: list[TesdaBatchRow]
    schedule_entries: list[ScheduleEntryRow]
    schedule_exceptions: list[ScheduleExceptionRow]
