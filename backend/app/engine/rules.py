"""Shared scheduling rules (engine.ts time helpers and the rules the prerequisite check uses)."""

import math

from app.engine.types import (
    DAYS,
    BlockRow,
    CurriculumVersionRow,
    Day,
    FacultyRow,
    SchoolData,
    SubjectRow,
    TermRow,
)

STEP = 30


def cmp_key(text: str) -> tuple[str, str]:
    """Sort key matching cmpText in engine.ts: case-insensitive, then code-point order."""
    return (text.lower(), text)


def _js_number(text: str) -> int:
    """Number(text) for an "HH" or "MM" part; NaN and empty read as 0 (the `|| 0` in toMinutes)."""
    try:
        value = float(text) if text.strip() else 0.0
    except ValueError:
        return 0
    if math.isnan(value) or math.isinf(value):
        return 0
    return int(value)


def to_minutes(time: str) -> int:
    parts = time.split(":")
    hours = _js_number(parts[0])
    minutes = _js_number(parts[1]) if len(parts) > 1 else 0
    return hours * 60 + minutes


def to_time(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def overlaps(a0: int, a1: int, b0: int, b1: int) -> bool:
    return a0 < b1 and b0 < a1


def fmt_num(value: float) -> str:
    """Format a number the way JS template strings do (3.0 prints as 3)."""
    return str(int(value)) if float(value).is_integer() else str(value)


def day_patterns(sessions: int) -> list[list[Day]]:
    """Day patterns per sessions per week (flowchart 19, note 4)."""
    if sessions <= 1:
        return [[d] for d in DAYS]
    if sessions == 2:
        return [["Mon", "Thu"], ["Tue", "Fri"], ["Wed", "Sat"]]
    if sessions == 3:
        return [["Mon", "Wed", "Fri"], ["Tue", "Thu", "Sat"]]
    return [list(DAYS[: min(sessions, len(DAYS))])]


def _start_year(term: TermRow) -> int:
    digits = ""
    for ch in term["academic_year"][:4].lstrip():
        if not ch.isdigit():
            break
        digits += ch
    return int(digits) if digits else 0


def is_tesda_course(db: SchoolData, course_id: str) -> bool:
    course = next((c for c in db["courses"] if c["id"] == course_id), None)
    program_id = course["program_id"] if course else None
    program = next((p for p in db["programs"] if p["id"] == program_id), None)
    return program is not None and program["name"].strip().upper() == "TESDA"


def curriculum_version_for(
    db: SchoolData, block: BlockRow, term: TermRow
) -> CurriculumVersionRow | None:
    """Flowchart 19, note 2: the curriculum version a block follows (None if none)."""
    course = next((c for c in db["courses"] if c["id"] == block["course_id"]), None)
    program_id = course["program_id"] if course else None
    program = next((p for p in db["programs"] if p["id"] == program_id), None)
    min_year = program["min_year"] if program else block["year_level"]
    entry_year = _start_year(term) - (block["year_level"] - min_year)
    versions = sorted(
        (v for v in db["curriculum_versions"] if v["course_id"] == block["course_id"]),
        key=lambda v: v["effective_year"],
    )
    for v in reversed(versions):
        if v["effective_year"] <= entry_year:
            return v
    return versions[0] if versions else None


def subject_offered(subject: SubjectRow, term: TermRow) -> bool:
    return subject["is_active"] and (
        subject["all_semesters"] or term["semester_type_id"] in subject["semester_type_ids"]
    )


def is_complete_teacher(f: FacultyRow) -> bool:
    return f["is_active"] and bool(f["department_id"]) and bool(f["employment_type_id"])


def teaches_level(f: FacultyRow, program_id: str | None) -> bool:
    return "all" in f["levels_taught"] or (
        program_id is not None and program_id in f["levels_taught"]
    )


def can_teach(f: FacultyRow, subject_id: str) -> bool:
    return f["can_teach_all"] or subject_id in f["subject_ids"]


def teacher_groups(
    db: SchoolData, subject: SubjectRow, eligible: list[FacultyRow]
) -> list[list[FacultyRow]]:
    """Flowchart 20, note 1: ranked teachers, then the subject's department, then the rest.

    Each non-ranked group is ordered by how many subjects they can teach (most first), then name.
    Returns the non-empty groups in order.
    """
    ranked_rows = sorted(
        (r for r in db["subject_teacher_priority"] if r["subject_id"] == subject["id"]),
        key=lambda r: r["rank"],
    )
    ranked: list[FacultyRow] = []
    for r in ranked_rows:
        found = next((f for f in eligible if f["id"] == r["faculty_id"]), None)
        if found is not None:
            ranked.append(found)
    ranked_ids = {f["id"] for f in ranked}
    active_subjects = sum(1 for s in db["subjects"] if s["is_active"])

    def skills(f: FacultyRow) -> int:
        return active_subjects if f["can_teach_all"] else len(f["subject_ids"])

    rest = [f for f in eligible if f["id"] not in ranked_ids]
    dept_id = subject["department_id"]
    same_dept = [f for f in rest if dept_id and f["department_id"] == dept_id]
    same_ids = {f["id"] for f in same_dept}
    other_dept = [f for f in rest if f["id"] not in same_ids]

    def by_skill(group: list[FacultyRow]) -> list[FacultyRow]:
        return sorted(group, key=lambda f: (-skills(f), cmp_key(f["name"])))

    return [g for g in (ranked, by_skill(same_dept), by_skill(other_dept)) if g]


def units_for(subject: SubjectRow, session_type: str) -> float:
    return subject["lecture_units"] if session_type == "lecture" else subject["lab_units"]


def class_key(faculty_id: str, subject_id: str, session_type: str, group: str) -> str:
    """Identifies one taught class; a merged class (shared group id) counts once."""
    return f"{faculty_id}|{subject_id}|{session_type}|{group}"


def teacher_loads(db: SchoolData, term_id: str) -> dict[str, float]:
    """Units a teacher already carries in a term (a merged class counts once)."""
    load: dict[str, float] = {}
    counted: set[str] = set()
    for s in db["schedule_entries"]:
        faculty_id = s["faculty_id"]
        if s["term_id"] != term_id or not faculty_id:
            continue
        group = s["merged_group_id"] if s["merged_group_id"] is not None else s["block_id"]
        key = class_key(faculty_id, s["subject_id"], s["session_type"], group)
        subject = next((x for x in db["subjects"] if x["id"] == s["subject_id"]), None)
        if key in counted or subject is None:
            continue
        counted.add(key)
        load[faculty_id] = load.get(faculty_id, 0) + units_for(subject, s["session_type"])
    return load
