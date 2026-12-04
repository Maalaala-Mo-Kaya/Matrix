"""Bulk uploads: curriculum (flowchart 14) and faculty (flowchart 15A), check and import.

Badges, severities, messages and summary keys follow the original bulk-upload rules. The browser
holds the staged rows (ADR-M05): a check is a pure read that flags every row; an import runs the
same check inside its own transaction and then saves everything, or nothing. The system never
merges or guesses. Lookup data is read once per request, never per row.
"""

import re
import uuid
from collections import Counter
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.models.academic import Course, Curriculum, CurriculumVersion, Subject, SubjectSemester
from app.models.faculty import Faculty, FacultyLevel, FacultySubject, FacultyTimeWindow
from app.models.reference import Department, EmploymentType, Program, SemesterType
from app.schemas.bulk import CheckedRow, CheckResult, Flag, ImportResult, Severity
from app.services.config_base import Body
from app.services.config_staff import _parse_windows

MAX_ROWS = 2000
CURRICULUM_COLUMNS = ("year_level", "semester", "code", "title", "lecture_units", "lab_units")
UNRESOLVED = "Resolve every flagged row before saving."
RACE = "Another change saved the same data first. Check the file again."
YEAR_PROMPT = "Enter the effective school year (for example 2024 for SY 2024-2025)."


def squash(value: str) -> str:
    """The `norm` rule: no whitespace at all, lowercase (codes and names compare this way)."""
    return "".join(value.split()).lower()


def _cell(value: object) -> str:
    if isinstance(value, str):
        return " ".join(value.split())
    return "" if value is None else str(value).strip()


@dataclass(frozen=True)
class Incoming:
    row_id: str
    values: dict[str, str]
    reviewed: bool
    use_existing: bool


def incoming_rows(body: Body) -> list[Incoming]:
    raw = body.get("rows")
    items: list[Any] = raw if isinstance(raw, list) else []
    if len(items) > MAX_ROWS:
        raise ApiProblem(400, f"A file can have at most {MAX_ROWS} rows.", "rows")
    rows: list[Incoming] = []
    for i, item in enumerate(items, start=1):
        row: dict[str, Any] = item if isinstance(item, dict) else {}
        values = row.get("values")
        cells: dict[str, Any] = values if isinstance(values, dict) else {}
        rows.append(
            Incoming(
                row_id=_cell(row.get("row_id")) or f"row-{i}",
                values={str(k): _cell(v) for k, v in cells.items()},
                reviewed=row.get("reviewed") is True,
                use_existing=row.get("use_existing") is True,
            )
        )
    return rows


def _checked(
    row: Incoming, flags: list[Flag], use_existing: bool, match_id: uuid.UUID | None
) -> CheckedRow:
    blocked = any(f.severity == "block" for f in flags)
    needs_review = any(f.severity == "review" for f in flags)
    ready = not blocked and (not needs_review or row.reviewed or use_existing)
    return CheckedRow(
        row_id=row.row_id,
        values=row.values,
        flags=flags,
        ready=ready,
        reviewed=row.reviewed,
        use_existing=use_existing,
        match_id=match_id,
    )


def _flag(badge: str, severity: Severity, message: str, field: str | None = None) -> Flag:
    return Flag(badge=badge, severity=severity, message=message, field=field)


def _result(rows: list[CheckedRow]) -> CheckResult:
    return CheckResult(rows=rows, can_save=bool(rows) and all(r.ready for r in rows))


async def _commit_or_race(db: AsyncSession) -> None:
    try:
        await db.flush()
    except IntegrityError as exc:
        raise ApiProblem(409, RACE) from exc


# ---------- curriculum ----------


@dataclass(frozen=True)
class _Known:
    """A live subject with the semester types it is taught in."""

    id: uuid.UUID
    code: str
    title: str
    lecture_units: int
    lab_units: int
    all_semesters: bool
    semester_type_ids: frozenset[uuid.UUID]


@dataclass(frozen=True)
class _Plan:
    """What the check decided about one row, kept for the import."""

    semester: SemesterType | None
    year: int
    lecture: int | None
    lab: int | None
    existing: _Known | None
    title_owner: _Known | None
    row_exists: bool


@dataclass(frozen=True)
class _CurriculumCheck:
    course_id: uuid.UUID
    rows: list[CheckedRow]
    plans: list[_Plan]
    result: CheckResult


async def _live_subjects(db: AsyncSession) -> list[_Known]:
    links: dict[uuid.UUID, set[uuid.UUID]] = {}
    stmt = select(SubjectSemester.subject_id, SubjectSemester.semester_type_id).where(
        SubjectSemester.archived_at.is_(None)
    )
    for subject_id, type_id in (await db.execute(stmt)).all():
        links.setdefault(subject_id, set()).add(type_id)
    rows = (await db.execute(select(Subject).where(Subject.archived_at.is_(None)))).scalars()
    return [
        _Known(
            s.id,
            s.code,
            s.title,
            s.lecture_units,
            s.lab_units,
            s.all_semesters,
            frozenset(links.get(s.id, set())),
        )
        for s in rows
    ]


def _semester_for(types: list[SemesterType], heading: str) -> SemesterType | None:
    h = heading.strip().lower()
    if not h:
        return None
    for t in types:
        words = [t.name, t.code, *t.aliases.split(",")]
        if h in [w.strip().lower() for w in words if w.strip()]:
            return t
    return None


_UNIT = re.compile(r"^\(?\s*(\d+(?:\.\d+)?)\s*\)?$")


def _units(raw: str) -> int | None:
    """Whole units 0-30 (also written like `(3)`); anything else is not a unit value."""
    m = _UNIT.match(raw)
    if not m:
        return None
    number = float(m.group(1))
    return int(number) if number == int(number) and number <= 30 else None


def _similar_code(code: str, by_code: dict[str, _Known]) -> _Known | None:
    """An existing subject whose code differs in exactly one character (GE5103 vs GE6103).

    Photo reading confuses look-alike digits on faded print; this catches it at review.
    """
    key = squash(code)
    for other, subject in by_code.items():
        if len(other) == len(key) and sum(a != b for a, b in zip(other, key, strict=True)) == 1:
            return subject
    return None


async def course_of(db: AsyncSession, body: Body) -> Course:
    missing = ApiProblem(400, "Choose the course this prospectus belongs to.", "course_id")
    raw = body.get("course_id")
    try:
        key = uuid.UUID(raw) if isinstance(raw, str) else None
    except ValueError:
        key = None
    course = (
        (
            await db.execute(select(Course).where(Course.id == key, Course.archived_at.is_(None)))
        ).scalar_one_or_none()
        if key
        else None
    )
    if course is None:
        raise missing
    return course


def _effective_year(body: Body) -> int | None:
    raw = body.get("effective_year")
    if isinstance(raw, bool) or not isinstance(raw, int | float | str):
        return None
    try:
        number = float(raw)
    except ValueError:
        return None
    return int(number) if number == int(number) else None


async def _check_curriculum(db: AsyncSession, body: Body) -> _CurriculumCheck:
    course = await course_of(db, body)
    program = (
        await db.execute(select(Program).where(Program.id == course.program_id))
    ).scalar_one()
    effective = _effective_year(body)
    rows = incoming_rows(body)

    types = list(
        (await db.execute(select(SemesterType).where(SemesterType.archived_at.is_(None)))).scalars()
    )
    subjects = await _live_subjects(db)
    by_code = {squash(s.code): s for s in subjects}
    by_title = {squash(s.title): s for s in subjects}
    version_id = (
        await db.execute(
            select(CurriculumVersion.id).where(
                CurriculumVersion.archived_at.is_(None),
                CurriculumVersion.course_id == course.id,
                CurriculumVersion.effective_year == effective,
            )
        )
    ).scalar_one_or_none()
    listed: set[tuple[uuid.UUID, int, uuid.UUID]] = set()
    if version_id is not None:
        stmt = select(Curriculum.subject_id, Curriculum.year_level, Curriculum.semester_type_id)
        stmt = stmt.where(Curriculum.archived_at.is_(None), Curriculum.version_id == version_id)
        listed = {(s, y, t) for s, y, t in (await db.execute(stmt)).all()}

    code_count = Counter(squash(r.values["code"]) for r in rows if r.values.get("code"))
    title_count = Counter(squash(r.values["title"]) for r in rows if r.values.get("title"))

    checked: list[CheckedRow] = []
    plans: list[_Plan] = []
    for r in rows:
        v = r.values
        flags: list[Flag] = []
        for col in CURRICULUM_COLUMNS:
            if not v.get(col):
                flags.append(
                    _flag("Needs Input", "block", f"{col.replace('_', ' ')} is empty.", col)
                )
        year_text = v.get("year_level", "")
        year = int(year_text) if year_text.isdigit() else 0
        if year_text and not (program.min_year <= year <= program.max_year):
            flags.append(
                _flag(
                    "Incorrect Data",
                    "block",
                    f"Year level must be {program.min_year}–{program.max_year} for {program.name}.",
                    "year_level",
                )
            )
        semester_text = v.get("semester", "")
        semester = _semester_for(types, semester_text)
        if semester_text and semester is None:
            flags.append(
                _flag(
                    "Incorrect Data",
                    "block",
                    f'"{semester_text}" matches no semester type or its other words.',
                    "semester",
                )
            )
        lecture = _units(v.get("lecture_units", ""))
        lab = _units(v.get("lab_units", ""))
        if v.get("lecture_units") and lecture is None:
            flags.append(
                _flag("Incorrect Data", "block", "Lecture units must be a number.", "lecture_units")
            )
        if v.get("lab_units") and lab is None:
            flags.append(
                _flag("Incorrect Data", "block", "Lab units must be a number.", "lab_units")
            )
        if lecture == 0 and lab == 0:
            flags.append(
                _flag(
                    "Incorrect Data",
                    "block",
                    "Lecture and lab units cannot both be 0.",
                    "lab_units",
                )
            )

        code, title = v.get("code", ""), v.get("title", "")
        if code and code_count[squash(code)] > 1:
            flags.append(
                _flag(
                    "Duplicate in File",
                    "block",
                    "This code appears more than once in the file.",
                    "code",
                )
            )
        elif title and title_count[squash(title)] > 1:
            flags.append(
                _flag(
                    "Duplicate in File",
                    "block",
                    "This title appears more than once in the file.",
                    "title",
                )
            )

        existing = by_code.get(squash(code)) if code else None
        title_owner = by_title.get(squash(title)) if title else None
        can_use_existing = False
        if existing is not None:
            if squash(existing.title) != squash(title):
                flags.append(
                    _flag(
                        "Code-Title Mismatch",
                        "review",
                        f'{existing.code} already exists as "{existing.title}". Marked reviewed, '
                        "the row uses that existing subject; "
                        "to add a new subject, change the code.",
                        "title",
                    )
                )
            else:
                same_units = existing.lecture_units == lecture and existing.lab_units == lab
                taught = (
                    semester is None
                    or existing.all_semesters
                    or semester.id in existing.semester_type_ids
                )
                if not taught and semester is not None:
                    flags.append(
                        _flag(
                            "Semester Not Offered",
                            "review",
                            f"{existing.code} is not taught in the {semester.name}.",
                            "semester",
                        )
                    )
                flags.append(
                    _flag(
                        "Duplicate Code",
                        "review",
                        "This subject already exists. Use the existing subject?"
                        if same_units
                        else "This code exists with different units.",
                        "code",
                    )
                )
                can_use_existing = same_units and taught
        elif title_owner is not None:
            flags.append(
                _flag(
                    "Matching Title Found",
                    "review",
                    f"The title already exists under {title_owner.code}.",
                    "title",
                )
            )
        elif code and (near := _similar_code(code, by_code)) is not None:
            flags.append(
                _flag(
                    "Similar Code Found",
                    "review",
                    f'{near.code} ("{near.title}") already exists. If {code} is a misread, '
                    f"change it to {near.code}; marked reviewed, {code} is added as a new subject.",
                    "code",
                )
            )
        row_exists = bool(
            version_id is not None
            and existing is not None
            and semester is not None
            and (existing.id, year, semester.id) in listed
        )
        if row_exists:
            flags.append(
                _flag(
                    "Curriculum Row Exists",
                    "review",
                    "This version already lists the subject in this year and semester.",
                )
            )
        match = existing or title_owner
        checked.append(
            _checked(r, flags, r.use_existing and can_use_existing, match.id if match else None)
        )
        plans.append(_Plan(semester, year, lecture, lab, existing, title_owner, row_exists))
    return _CurriculumCheck(course.id, checked, plans, _result(checked))


async def check_curriculum(db: AsyncSession, body: Body) -> CheckResult:
    return (await _check_curriculum(db, body)).result


async def import_curriculum(db: AsyncSession, body: Body) -> ImportResult:
    check = await _check_curriculum(db, body)
    if not check.result.can_save:
        raise ApiProblem(409, UNRESOLVED)
    year = _effective_year(body)
    if year is None or year < 1990 or year > 2100:
        raise ApiProblem(409, YEAR_PROMPT, "effective_year")

    version = (
        await db.execute(
            select(CurriculumVersion).where(
                CurriculumVersion.archived_at.is_(None),
                CurriculumVersion.course_id == check.course_id,
                CurriculumVersion.effective_year == year,
            )
        )
    ).scalar_one_or_none()
    if version is None:
        version = CurriculumVersion(course_id=check.course_id, effective_year=year)
        db.add(version)
        await _commit_or_race(db)

    created = skipped = 0
    placed: list[Curriculum] = []
    for row, plan in zip(check.rows, check.plans, strict=True):
        if plan.semester is None:
            continue  # unreachable: a row without a known semester is blocked
        if plan.row_exists:
            skipped += 1
            continue
        if plan.existing is not None:
            subject_id = plan.existing.id
        else:
            if plan.title_owner is not None:
                raise ApiProblem(
                    409,
                    f"{row.values['code']}: the title already exists under "
                    f"{plan.title_owner.code}. Change the code or the title.",
                    "title",
                )
            subject = Subject(
                code=row.values["code"].upper(),
                title=row.values["title"],
                lecture_units=plan.lecture or 0,
                lab_units=plan.lab or 0,
                all_semesters=False,
                is_active=True,
            )
            db.add(subject)
            await _commit_or_race(db)
            db.add(SubjectSemester(subject_id=subject.id, semester_type_id=plan.semester.id))
            subject_id = subject.id
            created += 1
        placed.append(
            Curriculum(
                version_id=version.id,
                subject_id=subject_id,
                year_level=plan.year,
                semester_type_id=plan.semester.id,
            )
        )
    db.add_all(placed)
    await _commit_or_race(db)
    return ImportResult(
        summary={
            "curriculum_rows": len(placed),
            "new_subjects": created,
            "skipped": skipped,
            "version_id": str(version.id),
        }
    )


# ---------- faculty ----------

_WINDOW = re.compile(r"^([A-Za-z]{3})\w*\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$")


def _parse_window_text(raw: str) -> list[tuple[str, str, str]]:
    """`Mon 08:00-12:00; Tue 13:00-17:00` to (day, start, end); a bad part raises ApiProblem."""
    out: list[tuple[str, str, str]] = []
    for part in (p.strip() for p in raw.split(";")):
        if not part:
            continue
        m = _WINDOW.match(part)
        if m is None:
            raise ApiProblem(400, f'"{part}" is not like "Mon 08:00-12:00".')
        day = m.group(1)[0].upper() + m.group(1)[1:3].lower()
        out.append((day, m.group(2).zfill(5), m.group(3).zfill(5)))
    return out


def _windows_of(raw: str) -> list[tuple[str, Any, Any]]:
    """Validated windows as (day, start, end) with real times; raises ApiProblem(400, message)."""
    if not raw:
        return []
    parts = _parse_window_text(raw)
    for day, start, end in parts:
        if day not in ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat"):
            raise ApiProblem(400, f'"{day} {start}-{end}" is not like "Mon 08:00-12:00".')
        if end <= start:
            raise ApiProblem(400, f'"{day} {start}-{end}": the end must be later than the start.')
    body = {"time_windows": [{"day": d, "start": s, "end": e} for d, s, e in parts]}
    return _parse_windows(body)


def _names(raw: str, separators: str) -> list[str]:
    return [p.strip() for p in re.split(separators, raw) if p.strip()] if raw else []


@dataclass(frozen=True)
class _Lookups:
    departments: dict[str, uuid.UUID]
    employment: dict[str, uuid.UUID]
    programs: dict[str, uuid.UUID]
    subject_by_code: dict[str, uuid.UUID]
    subject_by_title: dict[str, uuid.UUID]
    teachers: dict[tuple[str, uuid.UUID | None], uuid.UUID]


@dataclass(frozen=True)
class _TeacherPlan:
    department_id: uuid.UUID | None
    employment_id: uuid.UUID | None
    levels: list[uuid.UUID]
    teaches_all_levels: bool
    can_teach_all: bool
    subject_ids: list[uuid.UUID]
    windows: list[tuple[str, Any, Any]]
    duplicate_id: uuid.UUID | None


async def _lookups(db: AsyncSession) -> _Lookups:
    async def names(model: Any, *where: Any) -> dict[str, uuid.UUID]:
        stmt = select(model.name, model.id).where(model.archived_at.is_(None), *where)
        return {squash(n): i for n, i in (await db.execute(stmt)).all()}

    subjects = (
        await db.execute(
            select(Subject.id, Subject.code, Subject.title).where(Subject.archived_at.is_(None))
        )
    ).all()
    teachers = (
        await db.execute(
            select(Faculty.id, Faculty.name, Faculty.department_id).where(
                Faculty.archived_at.is_(None)
            )
        )
    ).all()
    return _Lookups(
        departments=await names(Department, Department.is_active.is_(True)),
        employment=await names(EmploymentType),
        programs=await names(Program),
        subject_by_code={squash(c): i for i, c, _ in subjects},
        subject_by_title={squash(t): i for i, _, t in subjects},
        teachers={(squash(n), d): i for i, n, d in teachers},
    )


async def _check_faculty(
    db: AsyncSession, body: Body
) -> tuple[list[CheckedRow], list[_TeacherPlan], CheckResult]:
    rows = incoming_rows(body)
    lk = await _lookups(db)
    key_count = Counter(
        f"{squash(r.values['name'])}|{squash(r.values.get('department', ''))}"
        for r in rows
        if r.values.get("name")
    )
    checked: list[CheckedRow] = []
    plans: list[_TeacherPlan] = []
    for r in rows:
        v = r.values
        flags: list[Flag] = []
        name = v.get("name", "")
        if not name:
            flags.append(_flag("Needs Input", "block", "The teacher needs a name.", "name"))
        dept_text = v.get("department", "")
        department = lk.departments.get(squash(dept_text)) if dept_text else None
        if dept_text and department is None:
            flags.append(
                _flag(
                    "Unknown Department",
                    "block",
                    f'No department is named "{dept_text}".',
                    "department",
                )
            )
        emp_text = v.get("employment_type", "")
        employment = lk.employment.get(squash(emp_text)) if emp_text else None
        if emp_text and employment is None:
            flags.append(
                _flag(
                    "Unknown Employment Type",
                    "block",
                    f'No employment type is named "{emp_text}".',
                    "employment_type",
                )
            )

        subject_names = _names(v.get("subjects", ""), ";")
        can_teach_all = len(subject_names) == 1 and squash(subject_names[0]) == "all"
        subject_ids: list[uuid.UUID] = []
        unknown: list[str] = []
        for s in [] if can_teach_all else subject_names:
            found = lk.subject_by_code.get(squash(s)) or lk.subject_by_title.get(squash(s))
            if found is None:
                unknown.append(s)
            elif found not in subject_ids:
                subject_ids.append(found)
        if unknown:
            flags.append(
                _flag("Unknown Subject", "block", f"Unknown: {', '.join(unknown)}.", "subjects")
            )

        level_names = _names(v.get("levels", ""), r"[;,]")
        all_levels = not level_names or any(squash(n) == "all" for n in level_names)
        levels: list[uuid.UUID] = []
        bad_levels: list[str] = []
        for n in level_names:
            if squash(n) == "all":
                continue
            found = lk.programs.get(squash(n))
            if found is None:
                bad_levels.append(n)
            elif found not in levels:
                levels.append(found)
        if bad_levels:
            flags.append(
                _flag(
                    "Incorrect Data", "block", f"Unknown level: {', '.join(bad_levels)}.", "levels"
                )
            )

        windows: list[tuple[str, Any, Any]] = []
        try:
            windows = _windows_of(v.get("windows", ""))
        except ApiProblem as err:
            flags.append(_flag("Incorrect Time Window", "block", err.message, "windows"))

        if name and key_count[f"{squash(name)}|{squash(dept_text)}"] > 1:
            flags.append(
                _flag(
                    "Duplicate in File",
                    "block",
                    "The same name and department appear twice in this file.",
                    "name",
                )
            )
        duplicate = lk.teachers.get((squash(name), department)) if name else None
        if duplicate is not None:
            flags.append(
                _flag(
                    "Duplicate Teacher",
                    "review",
                    "A teacher with this name already exists in this department. "
                    "Keep as a new teacher?",
                    "name",
                )
            )
        missing = [
            label
            for label, present in (
                ("department", dept_text),
                ("employment type", emp_text),
                ("time windows", v.get("windows")),
                ("subjects", v.get("subjects")),
            )
            if not present
        ]
        if missing:
            flags.append(
                _flag(
                    "Incomplete",
                    "info",
                    f"Missing {', '.join(missing)}. The teacher can be saved and completed later.",
                )
            )
        checked.append(_checked(r, flags, False, duplicate))
        plans.append(
            _TeacherPlan(
                department,
                employment,
                levels,
                all_levels,
                can_teach_all,
                subject_ids,
                windows,
                duplicate,
            )  # fmt: skip
        )
    return checked, plans, _result(checked)


async def check_faculty(db: AsyncSession, body: Body) -> CheckResult:
    return (await _check_faculty(db, body))[2]


async def import_faculty(db: AsyncSession, body: Body) -> ImportResult:
    checked, plans, result = await _check_faculty(db, body)
    if not result.can_save:
        raise ApiProblem(409, UNRESOLVED)
    for row, plan in zip(checked, plans, strict=True):
        # The department+name index cannot hold two live teachers, reviewed or not.
        if plan.duplicate_id is not None and plan.department_id is not None:
            raise ApiProblem(
                409,
                f"{row.values['name']}: this department already has a teacher with this name.",
                "name",
            )
    incomplete = 0
    for row, plan in zip(checked, plans, strict=True):
        teacher = Faculty(
            name=row.values["name"],
            department_id=plan.department_id,
            employment_type_id=plan.employment_id,
            teaches_all_levels=plan.teaches_all_levels,
            can_teach_all=plan.can_teach_all,
            is_active=True,
        )
        db.add(teacher)
        await db.flush()
        if plan.department_id is None or plan.employment_id is None:
            incomplete += 1
        db.add_all(
            FacultyLevel(faculty_id=teacher.id, program_id=p)
            for p in ([] if plan.teaches_all_levels else plan.levels)
        )
        db.add_all(FacultySubject(faculty_id=teacher.id, subject_id=s) for s in plan.subject_ids)
        db.add_all(
            FacultyTimeWindow(faculty_id=teacher.id, day=d, start_time=s, end_time=e)
            for d, s, e in plan.windows
        )
    await _commit_or_race(db)
    return ImportResult(summary={"teachers": len(checked), "incomplete": incomplete})
