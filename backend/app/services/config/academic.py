"""Courses, blocks, subjects and TESDA batches of the Configuration API (B2b).

Messages, field keys and rules follow the original configuration rules exactly.
"""

import uuid
from datetime import date
from typing import Any

from sqlalchemy import Select, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.core.security import utcnow
from app.models.academic import (
    Block,
    Course,
    Curriculum,
    CurriculumVersion,
    Subject,
    SubjectSemester,
    TesdaBatch,
)
from app.models.reference import (
    AcademicTerm,
    Department,
    Program,
    RoomType,
    SemesterType,
    TimeShift,
)
from app.models.schedule import ScheduleEntry
from app.services.config.base import (
    NOT_FOUND,
    Body,
    ResourceDef,
    Values,
    boolean,
    end_after_start,
    fmt_time,
    hhmm,
    id_list,
    integer,
    integer_optional,
    invalid,
    is_taken,
    live_count,
    ref,
    ref_optional,
    sync_links,
    text,
)
from app.services.hub import workspace_term_id

Usage = list[tuple[str, Select[Any]]]

LETTER_COUNT = 702  # A..Z then AA..ZZ


# ---------- shared helpers ----------


def block_letter(index: int) -> str:
    """A, B ... Z, AA, AB ... ZZ."""
    if index < 26:
        return chr(65 + index)
    n = index - 26
    return chr(65 + n // 26) + chr(65 + n % 26)


def letter_index(letter: str) -> int:
    if len(letter) == 1:
        return ord(letter) - 65
    return 26 + (ord(letter[0]) - 65) * 26 + (ord(letter[1]) - 65)


async def next_letters(
    db: AsyncSession, course_id: uuid.UUID, year: int, type_id: uuid.UUID, count: int
) -> list[str]:
    stmt = select(Block.letter).where(
        Block.archived_at.is_(None),
        Block.course_id == course_id,
        Block.year_level == year,
        Block.semester_type_id == type_id,
    )
    used = {letter_index(letter) for letter in (await db.execute(stmt)).scalars()}
    free = (i for i in range(LETTER_COUNT) if i not in used)
    return [block_letter(i) for i, _ in zip(free, range(count), strict=False)]


async def check_year_level(db: AsyncSession, course_id: uuid.UUID, year: int) -> None:
    stmt = (
        select(Program).join(Course, Course.program_id == Program.id).where(Course.id == course_id)
    )
    program = (await db.execute(stmt)).scalar_one_or_none()
    if program and (year < program.min_year or year > program.max_year):
        raise invalid(
            "year_level",
            f"{program.name} year levels run from {program.min_year} to {program.max_year}.",
        )


def block_name(course: Course, year: int, semester: SemesterType, letter: str) -> str:
    return f"{course.code}{year}{semester.code}{letter}"


# ---------- courses ----------

_CODE_FORMAT = "Use letters and digits only, starting with a letter."


async def _build_course(db: AsyncSession, body: Body, existing: Course | None) -> Values:
    name = text(body, "name", "Course name")
    if existing:
        department_id = existing.department_id
    else:
        department_id = await ref(
            db, body, "department_id", "Department", Department, Department.is_active.is_(True)
        )
    clash = await is_taken(
        db, Course, Course.name, name, existing.id if existing else None,
        Course.department_id == department_id,
    )  # fmt: skip
    if clash:
        raise invalid("name", "This department already has a course with this name.")
    if existing:
        return {"name": name}
    code = text(body, "code", "Course code", max_length=10).upper()
    if not (code[0].isascii() and code[0].isalpha()) or not all(
        c.isascii() and (c.isalnum() or c == "-") for c in code
    ):
        raise invalid("code", _CODE_FORMAT)
    if await is_taken(db, Course, Course.code, code, None):
        raise invalid("code", "Another course already uses this code.")
    program_id = await ref(db, body, "program_id", "Program", Program)
    return {
        "code": code,
        "name": name,
        "department_id": department_id,
        "program_id": program_id,
        "is_active": True,
    }


def _course_row(r: Course) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "code": r.code,
        "name": r.name,
        "department_id": str(r.department_id),
        "program_id": str(r.program_id),
        "is_active": r.is_active,
    }


def _course_usage(rid: uuid.UUID) -> Usage:
    versions = select(CurriculumVersion.id).where(
        CurriculumVersion.archived_at.is_(None), CurriculumVersion.course_id == rid
    )
    return [
        ("blocks", live_count(Block, Block.course_id == rid)),
        ("curriculum rows", live_count(Curriculum, Curriculum.version_id.in_(versions))),
        ("TESDA batches", live_count(TesdaBatch, TesdaBatch.course_id == rid)),
    ]


# ---------- blocks ----------


async def _block_shift(db: AsyncSession, body: Body) -> Values:
    mode = body.get("shift_mode")
    if mode == "shift":
        shift = await ref(db, body, "time_shift_id", "Time shift", TimeShift)
        return {"time_shift_id": shift, "custom_start": None, "custom_end": None}
    if mode == "custom":
        start = hhmm(body, "custom_start", "Start time")
        end = hhmm(body, "custom_end", "End time")
        end_after_start(start, end, "custom_end")
        return {"time_shift_id": None, "custom_start": start, "custom_end": end}
    return {"time_shift_id": None, "custom_start": None, "custom_end": None}


async def _block_target(db: AsyncSession, body: Body) -> tuple[Course, int, SemesterType]:
    """The course, year level and semester type a new block (or several) belongs to."""
    course_id = await ref(db, body, "course_id", "Course", Course, Course.is_active.is_(True))
    year = integer(body, "year_level", "Year level", minimum=1, maximum=20)
    await check_year_level(db, course_id, year)
    type_id = await ref(
        db,
        body,
        "semester_type_id",
        "Semester type",
        SemesterType,
        SemesterType.is_active.is_(True),
    )
    course = await db.get(Course, course_id)
    semester = await db.get(SemesterType, type_id)
    if course is None or semester is None:  # refs were just checked; only a race gets here
        raise ApiProblem(404, NOT_FOUND)
    return course, year, semester


async def _build_block(db: AsyncSession, body: Body, existing: Block | None) -> Values:
    headcount = integer_optional(body, "headcount", "Headcount", minimum=1, maximum=1000)
    shift = await _block_shift(db, body)
    merge = boolean(body, "merge_eligible")
    if existing:
        return {"headcount": headcount, "merge_eligible": merge, **shift}
    course, year, semester = await _block_target(db, body)
    letter = (await next_letters(db, course.id, year, semester.id, 1) or [""])[0]
    if not letter:
        raise invalid("year_level", "All 702 block letters (A–ZZ) are used for this year level.")
    return {
        "course_id": course.id,
        "year_level": year,
        "semester_type_id": semester.id,
        "letter": letter,
        "name": block_name(course, year, semester, letter),
        "headcount": headcount,
        "merge_eligible": merge,
        **shift,
        "is_active": True,
    }


def _block_row(r: Block) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "course_id": str(r.course_id),
        "year_level": r.year_level,
        "semester_type_id": str(r.semester_type_id),
        "letter": r.letter,
        "name": r.name,
        "headcount": r.headcount,
        "merge_eligible": r.merge_eligible,
        "time_shift_id": str(r.time_shift_id) if r.time_shift_id else None,
        "custom_start": fmt_time(r.custom_start) if r.custom_start else None,
        "custom_end": fmt_time(r.custom_end) if r.custom_end else None,
        "is_active": r.is_active,
    }


def _block_usage(rid: uuid.UUID) -> Usage:
    return [("scheduled slots", live_count(ScheduleEntry, ScheduleEntry.block_id == rid))]


async def create_several_blocks(db: AsyncSession, body: Body) -> dict[str, Any]:
    """`count` blocks at once, named from the next free letters, with no headcount or shift yet."""
    course, year, semester = await _block_target(db, body)
    count = integer(body, "count", "Number of blocks", minimum=1, maximum=50)
    letters = await next_letters(db, course.id, year, semester.id, count)
    if len(letters) < count:
        raise invalid("count", f"Only {len(letters)} block letters are left for this year level.")
    rows = [
        Block(
            course_id=course.id,
            year_level=year,
            semester_type_id=semester.id,
            letter=letter,
            name=block_name(course, year, semester, letter),
            headcount=None,
            merge_eligible=False,
            time_shift_id=None,
            custom_start=None,
            custom_end=None,
            is_active=True,
        )
        for letter in letters
    ]
    db.add_all(rows)
    await db.flush()
    for row in rows:
        await db.refresh(row)
    return {"rows": [_block_row(r) for r in rows]}


# ---------- subjects ----------


async def _subject_duplicate(db: AsyncSession, code: str, existing_id: uuid.UUID | None) -> bool:
    """Codes compare without spaces and without case (as the unique index does)."""
    squashed = code.replace(" ", "").upper()
    stmt = select(Subject.id).where(
        Subject.archived_at.is_(None),
        func.upper(func.replace(Subject.code, " ", "")) == squashed,
    )
    if existing_id is not None:
        stmt = stmt.where(Subject.id != existing_id)
    return (await db.execute(stmt.limit(1))).first() is not None


async def _build_subject(db: AsyncSession, body: Body, existing: Subject | None) -> Values:
    own = existing.id if existing else None
    code = text(body, "code", "Subject code", max_length=20).upper()
    title = text(body, "title", "Descriptive title", max_length=160)
    if await _subject_duplicate(db, code, own):
        raise invalid("code", "Another subject already uses this code.")
    if await is_taken(db, Subject, Subject.title, title, own):
        raise invalid(
            "title", "This title already exists under another code. Change the code or the title."
        )
    lecture = integer(body, "lecture_units", "Lecture units", minimum=0, maximum=30)
    lab = integer(body, "lab_units", "Lab units", minimum=0, maximum=30)
    if lecture == 0 and lab == 0:
        raise invalid("lab_units", "Lecture and lab units cannot both be 0.")
    all_semesters = boolean(body, "all_semesters")
    types = await id_list(db, body, "semester_type_ids", "semester types", SemesterType)
    if not all_semesters and not types:
        raise invalid("semester_type_ids", "Choose All semester types, or at least one.")
    values: Values = {
        "code": code,
        "title": title,
        "lecture_units": lecture,
        "lab_units": lab,
        "all_semesters": all_semesters,
        "lecture_room_type_id": await ref_optional(
            db, body, "lecture_room_type_id", "Lecture room type", RoomType
        ),
        "lab_room_type_id": await ref_optional(
            db, body, "lab_room_type_id", "Lab room type", RoomType
        ),
        "lecture_sessions": integer_optional(
            body, "lecture_sessions", "Lecture sessions per week", minimum=1, maximum=6
        ),
        "lab_sessions": integer_optional(
            body, "lab_sessions", "Lab sessions per week", minimum=1, maximum=6
        ),
        "department_id": await ref_optional(db, body, "department_id", "Department", Department),
        "_links": [] if all_semesters else types,
    }
    if existing is None:
        values["is_active"] = True
    return values


async def _save_subject_links(
    db: AsyncSession, row: Subject, types: list[uuid.UUID], request_id: uuid.UUID
) -> None:
    await sync_links(
        db,
        SubjectSemester,
        SubjectSemester.subject_id == row.id,
        lambda link: link.semester_type_id,
        {t: {"subject_id": row.id, "semester_type_id": t} for t in types},
        request_id,
    )


async def _subject_extras(db: AsyncSession, rows: list[Any]) -> dict[uuid.UUID, Values]:
    stmt = select(SubjectSemester.subject_id, SubjectSemester.semester_type_id).where(
        SubjectSemester.archived_at.is_(None),
        SubjectSemester.subject_id.in_([r.id for r in rows]),
    ).order_by(SubjectSemester.id)  # fmt: skip
    out: dict[uuid.UUID, Values] = {r.id: {"semester_type_ids": []} for r in rows}
    for subject_id, type_id in (await db.execute(stmt)).all():
        out[subject_id]["semester_type_ids"].append(str(type_id))
    return out


def _subject_row(r: Subject) -> dict[str, Any]:
    def opt(value: uuid.UUID | None) -> str | None:
        return str(value) if value else None

    return {
        "id": str(r.id),
        "code": r.code,
        "title": r.title,
        "lecture_units": r.lecture_units,
        "lab_units": r.lab_units,
        "all_semesters": r.all_semesters,
        "lecture_room_type_id": opt(r.lecture_room_type_id),
        "lab_room_type_id": opt(r.lab_room_type_id),
        "lecture_sessions": r.lecture_sessions,
        "lab_sessions": r.lab_sessions,
        "department_id": opt(r.department_id),
        "is_active": r.is_active,
    }


def _subject_usage(rid: uuid.UUID) -> Usage:
    return [("curriculum rows", live_count(Curriculum, Curriculum.subject_id == rid))]


# ---------- TESDA batches ----------


def _date(body: Body, key: str, label: str) -> date | None:
    raw = body.get(key)
    if raw is None or raw == "":
        return None
    try:
        if not isinstance(raw, str) or len(raw) != 10:
            raise ValueError(raw)
        return date.fromisoformat(raw)
    except ValueError:
        raise invalid(key, f"{label} must be a date.") from None


async def _guard_batch(db: AsyncSession, existing: TesdaBatch | None) -> str | None:
    live_terms = live_count(AcademicTerm)
    if (await db.execute(live_terms)).scalar_one() == 0:
        return "Create a term first."
    if existing is not None:
        term = await db.get(AcademicTerm, existing.term_id)
        if term and term.is_archived:
            return "Archived terms are read-only."
    return None


async def _batch_term(db: AsyncSession, body: Body, existing: TesdaBatch | None) -> AcademicTerm:
    """A batch belongs to one term: the term in the request, else the workspace term."""
    if existing:
        term = await db.get(AcademicTerm, existing.term_id)
    else:
        raw = body.get("term_id")
        key: uuid.UUID | None = None
        if raw is None:
            key = await workspace_term_id(db)
        elif isinstance(raw, str):
            try:
                key = uuid.UUID(raw)
            except ValueError:
                key = None
        stmt = select(AcademicTerm).where(
            AcademicTerm.id == key, AcademicTerm.archived_at.is_(None)
        )
        term = (await db.execute(stmt)).scalar_one_or_none() if key else None
    if term is None:
        raise invalid("term_id", "Choose the term for this batch.")
    if term.is_archived:
        raise invalid("term_id", "Archived terms are read-only.")
    return term


async def _build_batch(db: AsyncSession, body: Body, existing: TesdaBatch | None) -> Values:
    term = await _batch_term(db, body, existing)
    start = _date(body, "start_date", "Start date")
    end = _date(body, "end_date", "End date")
    if (start is None) != (end is None):
        raise invalid(
            "end_date" if start else "start_date",
            "Fill in both dates, or leave both blank (dates pending).",
        )
    if start and end and end < start:
        raise invalid("end_date", "The end date must be on or after the start date.")
    if existing:
        return {"start_date": start, "end_date": end}
    tesda = select(Program.id).where(Program.archived_at.is_(None), Program.name == "TESDA")
    course_id = await ref(
        db,
        body,
        "course_id",
        "TESDA course",
        Course,
        Course.is_active.is_(True),
        Course.program_id.in_(tesda),
    )
    year = integer(body, "year_level", "Year level", minimum=1, maximum=20)
    await check_year_level(db, course_id, year)
    dup = live_count(
        TesdaBatch,
        TesdaBatch.term_id == term.id,
        TesdaBatch.course_id == course_id,
        TesdaBatch.year_level == year,
    )
    if (await db.execute(dup)).scalar_one():
        raise invalid("year_level", "This course and year level already has a batch this term.")
    return {
        "term_id": term.id,
        "course_id": course_id,
        "year_level": year,
        "start_date": start,
        "end_date": end,
    }


def _batch_row(r: TesdaBatch) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "term_id": str(r.term_id),
        "course_id": str(r.course_id),
        "year_level": r.year_level,
        "start_date": r.start_date.isoformat() if r.start_date else None,
        "end_date": r.end_date.isoformat() if r.end_date else None,
    }


async def _archive_batch_entries(db: AsyncSession, row: TesdaBatch, request_id: uuid.UUID) -> None:
    """A batch's scheduled slots go with it (flowchart 07, note 8)."""
    await db.execute(
        update(ScheduleEntry)
        .where(ScheduleEntry.batch_id == row.id, ScheduleEntry.archived_at.is_(None))
        .values(archived_at=utcnow(), archived_request_id=request_id)
    )


ACADEMIC_RESOURCES: dict[str, ResourceDef] = {
    "courses": ResourceDef(
        model=Course,
        serialize=_course_row,
        build=_build_course,
        usage=_course_usage,
        deletable=False,
        deactivatable=True,
        conflicts={
            "uq_courses_code": ("code", "Another course already uses this code."),
            "uq_courses_department_name": (
                "name",
                "This department already has a course with this name.",
            ),
        },
    ),
    "blocks": ResourceDef(
        model=Block,
        serialize=_block_row,
        build=_build_block,
        usage=_block_usage,
        deletable=False,
        deactivatable=True,
        conflicts={
            "uq_blocks_course_year_semester_letter": (
                "year_level",
                "That block letter was just taken. Try again.",
            )
        },
    ),
    "subjects": ResourceDef(
        model=Subject,
        serialize=_subject_row,
        build=_build_subject,
        usage=_subject_usage,
        deletable=False,
        deactivatable=True,
        extras=_subject_extras,
        after_save=lambda db, row, links, rid: _save_subject_links(db, row, links or [], rid),
        conflicts={
            "uq_subjects_code": ("code", "Another subject already uses this code."),
            "uq_subjects_title": (
                "title",
                "This title already exists under another code. Change the code or the title.",
            ),
        },
    ),
    "tesda-batches": ResourceDef(
        model=TesdaBatch,
        serialize=_batch_row,
        build=_build_batch,
        usage=lambda rid: [],
        deletable=True,
        deactivatable=False,
        guard=_guard_batch,
        on_archive=_archive_batch_entries,
        conflicts={
            "uq_tesda_batches_term_course_year": (
                "year_level",
                "This course and year level already has a batch this term.",
            )
        },
    ),
}
