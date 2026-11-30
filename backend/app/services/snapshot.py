"""Bridge between the mock server's `SchoolData` JSON (schema v3) and the database.

`map_seed` turns seed.json into insert-ready rows (mock ids -> new UUIDv7). `build_snapshot`
is the inverse, from live rows back to the JSON shape. Both are pure (no database), driven by
the same table specs, so a round trip can be checked offline.
"""

import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time
from decimal import Decimal
from typing import Any

from sqlalchemy import func, insert, select, update
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.dml import UpdateBase

from app.models.academic import (
    Block,
    Course,
    Curriculum,
    CurriculumVersion,
    Subject,
    SubjectSemester,
    TesdaBatch,
)
from app.models.auth import AppState
from app.models.base import Base
from app.models.faculty import (
    Faculty,
    FacultyLevel,
    FacultySubject,
    FacultyTimeWindow,
    Room,
    RoomPriorityRule,
    SubjectTeacherPriority,
)
from app.models.reference import (
    AcademicTerm,
    Building,
    Department,
    EmploymentType,
    Program,
    RoomType,
    SemesterType,
    TimeShift,
    UnitRule,
)
from app.models.schedule import ScheduleEntry, ScheduleException

SCHEMA_VERSION = 3
ALL_LEVELS = "all"
MERGED_GROUPS = "merged_groups"  # pseudo table: a merged-class group id is not a row

Row = dict[str, Any]
Tables = Mapping[str, list[Row]]  # DB table name -> rows (column name -> value)
RefResolver = Callable[[str, Row], Any]

# Rows seeded by migration 0002: matched, never inserted.
REFERENCE_SEMESTER_CODES = {"1", "2", "S"}
REFERENCE_PROGRAMS = {"shs", "college", "tesda"}


@dataclass(frozen=True)
class Spec:
    """One seed table <-> one DB table. Field order is the seed's key order."""

    key: str
    model: type[Base]
    fields: tuple[str, ...]
    fks: Mapping[str, str] = field(default_factory=dict)  # field -> seed table it points to
    times: tuple[str, ...] = ()
    dates: tuple[str, ...] = ()
    stamps: tuple[str, ...] = ()
    optional: tuple[str, ...] = ()  # exported only when not null (the mock omits them)
    derived: tuple[str, ...] = ()  # in the seed only; no column (rebuilt on export)

    @property
    def table(self) -> str:
        return self.model.__tablename__


# Insert order = FK order. Reference tables (semester_types, programs) come first.
SPECS: tuple[Spec, ...] = (
    Spec("departments", Department, ("id", "name", "is_active")),
    Spec("buildings", Building, ("id", "name")),
    Spec("room_types", RoomType, ("id", "name")),
    Spec(
        "time_shifts",
        TimeShift,
        ("id", "name", "start_time", "end_time"),
        times=("start_time", "end_time"),
    ),
    Spec("employment_types", EmploymentType, ("id", "name", "min_units", "max_units")),
    Spec(
        "academic_terms",
        AcademicTerm,
        ("id", "academic_year", "semester_type_id", "is_archived", "finalized_at"),
        fks={"semester_type_id": "semester_types"},
        stamps=("finalized_at",),
        optional=("finalized_at",),
    ),
    Spec(
        "courses",
        Course,
        ("id", "code", "name", "department_id", "program_id", "is_active"),
        fks={"department_id": "departments", "program_id": "programs"},
    ),
    Spec(
        "rooms",
        Room,
        ("id", "building_id", "name", "capacity", "is_active", "room_type_id"),
        fks={"building_id": "buildings", "room_type_id": "room_types"},
    ),
    Spec(
        "room_priority_rules",
        RoomPriorityRule,
        ("id", "room_id", "department_id", "day", "start_time", "end_time"),
        fks={"room_id": "rooms", "department_id": "departments"},
        times=("start_time", "end_time"),
    ),
    Spec(
        "blocks",
        Block,
        (
            "id",
            "course_id",
            "year_level",
            "semester_type_id",
            "letter",
            "name",
            "headcount",
            "merge_eligible",
            "is_active",
            "time_shift_id",
            "custom_start",
            "custom_end",
        ),
        fks={
            "course_id": "courses",
            "semester_type_id": "semester_types",
            "time_shift_id": "time_shifts",
        },
        times=("custom_start", "custom_end"),
    ),
    # subjects / subject_semesters / faculties and its link tables are handled in code below.
    Spec(
        "curriculum_versions",
        CurriculumVersion,
        ("id", "course_id", "effective_year"),
        fks={"course_id": "courses"},
    ),
    Spec(
        "curriculum",
        Curriculum,
        ("id", "course_id", "subject_id", "version_id", "year_level", "semester_type_id"),
        fks={
            "course_id": "courses",
            "subject_id": "subjects",
            "version_id": "curriculum_versions",
            "semester_type_id": "semester_types",
        },
        derived=("course_id",),  # the version already knows its course
    ),
    Spec(
        "tesda_batches",
        TesdaBatch,
        ("id", "term_id", "course_id", "year_level", "start_date", "end_date"),
        fks={"term_id": "academic_terms", "course_id": "courses"},
        dates=("start_date", "end_date"),
    ),
    Spec(
        "schedule_entries",
        ScheduleEntry,
        (
            "id",
            "term_id",
            "subject_id",
            "block_id",
            "room_id",
            "faculty_id",
            "session_type",
            "day",
            "start_time",
            "end_time",
            "merged_group_id",
            "is_borrowed",
            "standby_room_id",
            "is_manual_override",
            "batch_id",
            "created_at",
        ),
        fks={
            "term_id": "academic_terms",
            "subject_id": "subjects",
            "block_id": "blocks",
            "room_id": "rooms",
            "faculty_id": "faculties",
            "merged_group_id": MERGED_GROUPS,
            "standby_room_id": "rooms",
            "batch_id": "tesda_batches",
        },
        times=("start_time", "end_time"),
        stamps=("created_at",),
    ),
    Spec(
        "schedule_exceptions",
        ScheduleException,
        (
            "id",
            "term_id",
            "status",
            "reason",
            "subject_id",
            "block_id",
            "session_type",
            "detail",
            "created_at",
            "entry_id",
            "resolved_at",
        ),
        fks={
            "term_id": "academic_terms",
            "subject_id": "subjects",
            "block_id": "blocks",
            "entry_id": "schedule_entries",
        },
        stamps=("created_at", "resolved_at"),
        optional=("session_type", "detail", "created_at", "entry_id", "resolved_at"),
    ),
)
SPEC_BY_KEY = {s.key: s for s in SPECS}

# Insert order across generic and hand-written tables (FK order).
INSERT_ORDER = (
    "departments",
    "buildings",
    "room_types",
    "time_shifts",
    "employment_types",
    "academic_terms",
    "courses",
    "rooms",
    "room_priority_rules",
    "blocks",
    "subjects",
    "subject_semesters",
    "curriculum_versions",
    "curriculum",
    "faculties",
    "faculty_levels",
    "faculty_subjects",
    "faculty_time_windows",
    "subject_teacher_priority",
    "tesda_batches",
    "schedule_entries",
    "schedule_exceptions",
)
INSERT_MODELS: dict[str, type[Base]] = {
    **{s.key: s.model for s in SPECS},
    "subjects": Subject,
    "subject_semesters": SubjectSemester,
    "faculties": Faculty,
    "faculty_levels": FacultyLevel,
    "faculty_subjects": FacultySubject,
    "faculty_time_windows": FacultyTimeWindow,
    "subject_teacher_priority": SubjectTeacherPriority,
}

SUBJECT_FIELDS = (
    "id",
    "code",
    "title",
    "is_active",
    "lecture_units",
    "lab_units",
    "all_semesters",
    "semester_type_ids",
    "lecture_room_type_id",
    "lab_room_type_id",
    "lecture_sessions",
    "lab_sessions",
    "department_id",
)
SUBJECT_PLAIN = (
    "code",
    "title",
    "is_active",
    "lecture_units",
    "lab_units",
    "all_semesters",
    "lecture_sessions",
    "lab_sessions",
)
SUBJECT_FKS = {
    "lecture_room_type_id": "room_types",
    "lab_room_type_id": "room_types",
    "department_id": "departments",
}


# ---------- value conversion ----------


def _to_json(value: Any) -> Any:
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, datetime):
        stamp = value.astimezone(UTC).isoformat(timespec="milliseconds")
        return stamp.replace("+00:00", "Z")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, time):
        return value.strftime("%H:%M")
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    return value


class Ids:
    """Mock id -> database id, one dict per seed table."""

    def __init__(self) -> None:
        self.maps: dict[str, dict[str, Any]] = {}

    def register(self, table: str, mock_id: str, value: Any = None) -> Any:
        new = uuid.uuid7() if value is None else value
        self.maps.setdefault(table, {})[mock_id] = new
        return new

    def get(self, table: str, mock_id: str) -> Any:
        known = self.maps.setdefault(table, {})
        if mock_id in known:
            return known[mock_id]
        if table == MERGED_GROUPS:
            return self.register(table, mock_id)
        raise KeyError(f"{table}: unknown id {mock_id!r}")


def _from_json(spec: Spec, name: str, value: Any, ids: Ids) -> Any:
    if value is None:
        return None
    if name in spec.fks:
        return ids.get(spec.fks[name], value)
    if name in spec.times:
        return time.fromisoformat(value)
    if name in spec.dates:
        return date.fromisoformat(value)
    if name in spec.stamps:
        return datetime.fromisoformat(value)
    return value


# ---------- seed -> rows ----------


@dataclass
class SeedRows:
    rows: dict[str, list[Row]]  # seed key (insert order) -> rows ready for the model
    unit_rules: list[Row]
    workspace_term_id: Any


def default_resolver(table: str, row: Row) -> Any:
    """Reference rows already live in the database: point at them with a scalar subquery."""
    if table == "semester_types":
        return (
            select(SemesterType.id)
            .where(SemesterType.code == row["code"], SemesterType.archived_at.is_(None))
            .scalar_subquery()
        )
    return (
        select(Program.id)
        .where(func.lower(Program.name) == row["name"].lower(), Program.archived_at.is_(None))
        .scalar_subquery()
    )


def _check_reference(seed: Mapping[str, Any]) -> None:
    for row in seed["semester_types"]:
        if row["code"] not in REFERENCE_SEMESTER_CODES:
            raise ValueError(f"semester type {row['code']!r} is not one seeded by migration 0002")
    for row in seed["programs"]:
        if row["name"].lower() not in REFERENCE_PROGRAMS:
            raise ValueError(f"program {row['name']!r} is not one seeded by migration 0002")


def map_seed(seed: Mapping[str, Any], resolve_ref: RefResolver = default_resolver) -> SeedRows:
    if seed.get("schema_version") != SCHEMA_VERSION:
        raise ValueError(f"seed schema_version must be {SCHEMA_VERSION}")
    _check_reference(seed)
    ids = Ids()
    for table in ("semester_types", "programs"):
        for row in seed[table]:
            ids.register(table, row["id"], resolve_ref(table, row))

    rows: dict[str, list[Row]] = {key: [] for key in INSERT_ORDER}

    def generic(spec: Spec) -> None:
        for src in seed.get(spec.key, []):
            out: Row = {}
            for name in spec.fields:
                if name not in src or name in spec.derived:
                    continue
                if name == "id":
                    out[name] = ids.register(spec.key, src[name])
                else:
                    out[name] = _from_json(spec, name, src[name], ids)
            rows[spec.key].append(out)

    version_course = {v["id"]: v["course_id"] for v in seed["curriculum_versions"]}
    for row in seed["curriculum"]:
        if version_course[row["version_id"]] != row["course_id"]:
            raise ValueError(f"curriculum {row['id']}: course differs from its version's course")

    for key in INSERT_ORDER:
        if key in SPEC_BY_KEY:
            generic(SPEC_BY_KEY[key])
        elif key == "subjects":
            _map_subjects(seed, ids, rows)
        elif key == "faculties":
            _map_faculties(seed, ids, rows)
        elif key == "subject_teacher_priority":
            for src in seed["subject_teacher_priority"]:
                rows[key].append(
                    {
                        "id": uuid.uuid7(),
                        "subject_id": ids.get("subjects", src["subject_id"]),
                        "faculty_id": ids.get("faculties", src["faculty_id"]),
                        "rank": src["rank"],
                    }
                )

    workspace = seed["workspace"]["term_id"]
    return SeedRows(
        rows=rows,
        unit_rules=[
            {"unit_type": r["unit_type"], "hours_per_unit": Decimal(str(r["hours_per_unit"]))}
            for r in seed["unit_rules"]
        ],
        workspace_term_id=None if workspace is None else ids.get("academic_terms", workspace),
    )


def _map_subjects(seed: Mapping[str, Any], ids: Ids, rows: dict[str, list[Row]]) -> None:
    for src in seed["subjects"]:
        out: Row = {"id": ids.register("subjects", src["id"])}
        out.update({name: src[name] for name in SUBJECT_PLAIN})
        for name, target in SUBJECT_FKS.items():
            out[name] = None if src[name] is None else ids.get(target, src[name])
        rows["subjects"].append(out)
        for st in src["semester_type_ids"]:
            rows["subject_semesters"].append(
                {
                    "id": uuid.uuid7(),
                    "subject_id": out["id"],
                    "semester_type_id": ids.get("semester_types", st),
                }
            )


def _map_faculties(seed: Mapping[str, Any], ids: Ids, rows: dict[str, list[Row]]) -> None:
    for src in seed["faculties"]:
        fid = ids.register("faculties", src["id"])
        levels: list[str] = src["levels_taught"]
        dept, emp = src["department_id"], src["employment_type_id"]
        rows["faculties"].append(
            {
                "id": fid,
                "name": src["name"],
                "department_id": None if dept is None else ids.get("departments", dept),
                "employment_type_id": None if emp is None else ids.get("employment_types", emp),
                "teaches_all_levels": ALL_LEVELS in levels,
                "can_teach_all": src["can_teach_all"],
                "is_active": src["is_active"],
            }
        )
        if ALL_LEVELS not in levels:
            for program in levels:
                rows["faculty_levels"].append(
                    {
                        "id": uuid.uuid7(),
                        "faculty_id": fid,
                        "program_id": ids.get("programs", program),
                    }
                )
        for subject in src["subject_ids"]:
            rows["faculty_subjects"].append(
                {
                    "id": uuid.uuid7(),
                    "faculty_id": fid,
                    "subject_id": ids.get("subjects", subject),
                }
            )
        for window in src["time_windows"]:
            rows["faculty_time_windows"].append(
                {
                    "id": uuid.uuid7(),
                    "faculty_id": fid,
                    "day": window["day"],
                    "start_time": time.fromisoformat(window["start"]),
                    "end_time": time.fromisoformat(window["end"]),
                }
            )


# ---------- rows -> snapshot ----------


def _spec_rows(spec: Spec, rows: list[Row]) -> list[Row]:
    out: list[Row] = []
    for row in rows:
        item: Row = {}
        for name in spec.fields:
            value = _to_json(row.get(name))
            if name in spec.optional and value is None:
                continue
            item[name] = value
        out.append(item)
    return out


def _grouped(rows: list[Row], column: str) -> dict[Any, list[Row]]:
    groups: dict[Any, list[Row]] = {}
    for row in rows:
        groups.setdefault(row[column], []).append(row)
    return groups


def build_snapshot(tables: Tables, term_id: uuid.UUID | None) -> dict[str, Any]:
    """Live rows -> `SchoolData`. Schedule rows are limited to `term_id`."""

    def spec_table(key: str) -> list[Row]:
        spec = SPEC_BY_KEY[key]
        rows = tables[spec.table]
        if key == "curriculum":
            course_of = {v["id"]: v["course_id"] for v in tables["curriculum_versions"]}
            rows = [{**r, "course_id": course_of[r["version_id"]]} for r in rows]
        if key in ("schedule_entries", "schedule_exceptions"):
            rows = [r for r in rows if term_id is not None and r["term_id"] == term_id]
        return _spec_rows(spec, rows)

    semesters = _grouped(tables["subject_semesters"], "subject_id")
    subjects: list[Row] = []
    for row in tables["subjects"]:
        item = {n: _to_json(row.get(n)) for n in SUBJECT_FIELDS}
        item["semester_type_ids"] = [
            _to_json(s["semester_type_id"]) for s in semesters.get(row["id"], [])
        ]
        subjects.append(item)

    levels = _grouped(tables["faculty_levels"], "faculty_id")
    quals = _grouped(tables["faculty_subjects"], "faculty_id")
    windows = _grouped(tables["faculty_time_windows"], "faculty_id")
    faculties = [
        {
            "id": _to_json(row["id"]),
            "name": row["name"],
            "department_id": _to_json(row["department_id"]),
            "employment_type_id": _to_json(row["employment_type_id"]),
            "is_active": row["is_active"],
            "levels_taught": (
                [ALL_LEVELS]
                if row["teaches_all_levels"]
                else [_to_json(x["program_id"]) for x in levels.get(row["id"], [])]
            ),
            "can_teach_all": row["can_teach_all"],
            "subject_ids": [_to_json(x["subject_id"]) for x in quals.get(row["id"], [])],
            "time_windows": [
                {
                    "day": w["day"],
                    "start": _to_json(w["start_time"]),
                    "end": _to_json(w["end_time"]),
                }
                for w in windows.get(row["id"], [])
            ],
        }
        for row in tables["faculties"]
    ]

    return {
        "schema_version": SCHEMA_VERSION,
        "admin_account": {},
        "security_questions": [],
        "recovery_state": {"attempts": 0, "locked_until": None},
        "sessions": [],
        "reset_tokens": [],
        "semester_types": [
            {
                "id": _to_json(r["id"]),
                "name": r["name"],
                "code": r["code"],
                "sort_order": r["sort_order"],
                "is_active": r["is_active"],
                "aliases": r["aliases"],
            }
            for r in tables["semester_types"]
        ],
        "academic_terms": spec_table("academic_terms"),
        "workspace": {"term_id": _to_json(term_id)},
        "departments": spec_table("departments"),
        "programs": [
            {
                "id": _to_json(r["id"]),
                "name": r["name"],
                "min_year": r["min_year"],
                "max_year": r["max_year"],
            }
            for r in tables["programs"]
        ],
        "courses": spec_table("courses"),
        "blocks": spec_table("blocks"),
        "time_shifts": spec_table("time_shifts"),
        "buildings": spec_table("buildings"),
        "room_types": spec_table("room_types"),
        "rooms": spec_table("rooms"),
        "room_priority_rules": spec_table("room_priority_rules"),
        "subjects": subjects,
        "unit_rules": [
            {"unit_type": r["unit_type"], "hours_per_unit": _to_json(r["hours_per_unit"])}
            for r in tables["unit_rules"]
        ],
        "subject_teacher_priority": [
            {
                "subject_id": _to_json(r["subject_id"]),
                "faculty_id": _to_json(r["faculty_id"]),
                "rank": r["rank"],
            }
            for r in tables["subject_teacher_priority"]
        ],
        "curriculum_versions": spec_table("curriculum_versions"),
        "curriculum": spec_table("curriculum"),
        "employment_types": spec_table("employment_types"),
        "faculties": faculties,
        "tesda_batches": spec_table("tesda_batches"),
        "schedule_entries": spec_table("schedule_entries"),
        "schedule_exceptions": spec_table("schedule_exceptions"),
    }


# ---------- database edges ----------

EXPORT_MODELS: tuple[type[Base], ...] = (
    SemesterType,
    Program,
    UnitRule,
    *(s.model for s in SPECS),
    Subject,
    SubjectSemester,
    Faculty,
    FacultyLevel,
    FacultySubject,
    FacultyTimeWindow,
    SubjectTeacherPriority,
)

# Order is the export sort key; everything else sorts by id (UUIDv7 = insertion order).
ORDER_BY = {"semester_types": "sort_order", "unit_rules": "unit_type"}
UNIT_ORDER = {"lecture": 0, "lab": 1}


def build_statements(seeded: SeedRows) -> list[UpdateBase]:
    """INSERTs in FK order, unit-rule hours aligned to the seed, and the workspace term."""
    stmts: list[UpdateBase] = [
        update(UnitRule)
        .where(UnitRule.unit_type == r["unit_type"], UnitRule.hours_per_unit != r["hours_per_unit"])
        .values(hours_per_unit=r["hours_per_unit"])
        for r in seeded.unit_rules
    ]
    for key in INSERT_ORDER:
        stmts += [insert(INSERT_MODELS[key]).values(**row) for row in seeded.rows[key]]
    if seeded.workspace_term_id is not None:
        wid = seeded.workspace_term_id
        stmts.append(
            pg_insert(AppState)
            .values(id=1, workspace_term_id=wid)
            .on_conflict_do_update(index_elements=[AppState.id], set_={"workspace_term_id": wid})
        )
    return stmts


def render_sql(stmts: list[UpdateBase]) -> str:
    """One literal statement per line, in a single transaction."""
    lines = ["BEGIN;"]
    for stmt in stmts:
        compiled = stmt.compile(
            dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}
        )
        lines.append(" ".join(str(compiled).split()) + ";")
    lines.append("COMMIT;")
    return "\n".join(lines) + "\n"


async def occupied_tables(db: AsyncSession) -> list[str]:
    """Seed tables that already hold live rows."""
    found: list[str] = []
    for key in INSERT_ORDER:
        model: Any = INSERT_MODELS[key]
        count = await db.scalar(
            select(func.count()).select_from(model).where(model.archived_at.is_(None))
        )
        if count:
            found.append(key)
    return found


async def load_tables(db: AsyncSession, term_id: uuid.UUID | None) -> dict[str, list[Row]]:
    """Live rows of every exported table, as plain dicts."""
    tables: dict[str, list[Row]] = {}
    for model in EXPORT_MODELS:
        mapper: Any = model
        sort = ORDER_BY.get(model.__tablename__, "id")
        query = select(model).where(mapper.archived_at.is_(None)).order_by(getattr(model, sort))
        if model in (ScheduleEntry, ScheduleException):
            query = query.where(mapper.term_id == term_id)
        columns = [c.key for c in model.__table__.columns]
        result = await db.scalars(query)
        tables[model.__tablename__] = [{c: getattr(obj, c) for c in columns} for obj in result]
    tables["unit_rules"].sort(key=lambda r: UNIT_ORDER[r["unit_type"]])
    return tables


async def workspace_term(db: AsyncSession) -> uuid.UUID | None:
    return await db.scalar(select(AppState.workspace_term_id).where(AppState.id == 1))
