import uuid
from dataclasses import dataclass, replace
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.models.academic import Block, Course, Curriculum, CurriculumVersion, Subject
from app.models.auth import AppState
from app.models.faculty import Faculty, Room
from app.models.reference import (
    AcademicTerm,
    Building,
    Department,
    Program,
    SemesterType,
)
from app.models.schedule import ScheduleEntry, ScheduleException
from app.schemas.hub import (
    BlocksPerCourse,
    DashboardSummaryDto,
    KpiCounts,
    ScheduleSummary,
    SetupCheck,
    TermDto,
    TermListDto,
    WorkspaceTermDto,
)


@dataclass(frozen=True)
class TermRow:
    id: uuid.UUID
    academic_year: str
    semester_type_id: uuid.UUID
    semester_name: str
    semester_code: str
    is_archived: bool
    rank: int

    @property
    def label(self) -> str:
        return f"AY {self.academic_year} · {self.semester_name}"


def _start_year(academic_year: str) -> int:
    try:
        return int(academic_year[:4])
    except ValueError:
        return 0


async def load_terms(db: AsyncSession) -> list[TermRow]:
    """Live terms, newest first (start year * 100 + the semester's order in the year)."""
    stmt = (
        select(AcademicTerm, SemesterType)
        .join(SemesterType, SemesterType.id == AcademicTerm.semester_type_id)
        .where(AcademicTerm.archived_at.is_(None))
    )
    rows = [
        TermRow(
            id=t.id,
            academic_year=t.academic_year,
            semester_type_id=t.semester_type_id,
            semester_name=s.name,
            semester_code=s.code,
            is_archived=t.is_archived,
            rank=_start_year(t.academic_year) * 100 + s.sort_order,
        )
        for t, s in (await db.execute(stmt)).all()
    ]
    rows.sort(key=lambda r: (-r.rank, str(r.id)))
    return rows


async def _stored_workspace(db: AsyncSession) -> uuid.UUID | None:
    # The single app_state row is created on demand; concurrent creators are harmless.
    await db.execute(pg_insert(AppState).values(id=1).on_conflict_do_nothing(index_elements=["id"]))
    return (await db.execute(select(AppState.workspace_term_id).where(AppState.id == 1))).scalar()


def _resolve(terms: list[TermRow], stored: uuid.UUID | None) -> uuid.UUID | None:
    if stored is not None and any(t.id == stored for t in terms):
        return stored
    return terms[0].id if terms else None


async def workspace_term_id(db: AsyncSession) -> uuid.UUID | None:
    return _resolve(await load_terms(db), await _stored_workspace(db))


def to_term_dto(t: TermRow) -> TermDto:
    return TermDto(
        id=t.id,
        academic_year=t.academic_year,
        semester_type_id=t.semester_type_id,
        semester_name=t.semester_name,
        semester_code=t.semester_code,
        is_archived=t.is_archived,
        label=t.label,
    )


def _term_list(terms: list[TermRow], workspace: uuid.UUID | None) -> TermListDto:
    return TermListDto(terms=[to_term_dto(t) for t in terms], workspace_term_id=workspace)


async def list_terms(db: AsyncSession) -> TermListDto:
    terms = await load_terms(db)
    return _term_list(terms, _resolve(terms, await _stored_workspace(db)))


async def select_workspace_term(db: AsyncSession, raw_id: str) -> WorkspaceTermDto:
    """A term newer than the current workspace archives every older non-archived term."""
    try:
        term_id = uuid.UUID(raw_id)
    except ValueError:
        raise ApiProblem(404, "That term does not exist.") from None
    terms = await load_terms(db)
    target = next((t for t in terms if t.id == term_id), None)
    if target is None:
        raise ApiProblem(404, "That term does not exist.")

    stored = await _stored_workspace(db)
    current_id = _resolve(terms, stored)
    current = next((t for t in terms if t.id == current_id), None)
    is_newer = current is None or target.rank > current.rank

    older = [t.id for t in terms if is_newer and not t.is_archived and t.rank < target.rank]
    if older:
        # Read-only term concept (is_archived), not the soft-delete archived_at.
        await db.execute(
            update(AcademicTerm).where(AcademicTerm.id.in_(older)).values(is_archived=True)
        )
    if stored != term_id:
        await db.execute(update(AppState).where(AppState.id == 1).values(workspace_term_id=term_id))

    if older:
        older_set = set(older)
        terms = [replace(t, is_archived=True) if t.id in older_set else t for t in terms]
    base = _term_list(terms, term_id)
    return WorkspaceTermDto(terms=base.terms, workspace_term_id=term_id, archived_count=len(older))


# ---------- dashboard ----------


def _plural(n: int, one: str, many: str | None = None) -> str:
    return f"{n} {one if n == 1 else (many or one + 's')}"


async def _count(db: AsyncSession, model: Any, *where: Any) -> int:
    stmt = select(func.count()).select_from(model).where(model.archived_at.is_(None), *where)
    return (await db.execute(stmt)).scalar_one()


async def dashboard_summary(db: AsyncSession) -> DashboardSummaryDto:
    terms = await load_terms(db)
    workspace = _resolve(terms, await _stored_workspace(db))
    term = next((t for t in terms if t.id == workspace), None)

    counts = KpiCounts(
        faculties=await _count(db, Faculty),
        buildings=await _count(db, Building),
        subjects=await _count(db, Subject),
        rooms=await _count(db, Room),
        programs=await _count(db, Program),
        departments=await _count(db, Department),
        courses=await _count(db, Course),
        blocks=await _count(db, Block),
    )
    active = KpiCounts(
        faculties=await _count(db, Faculty, Faculty.is_active),
        buildings=counts.buildings,
        subjects=await _count(db, Subject, Subject.is_active),
        rooms=await _count(db, Room, Room.is_active),
        programs=counts.programs,
        departments=await _count(db, Department, Department.is_active),
        courses=await _count(db, Course, Course.is_active),
        blocks=await _count(db, Block, Block.is_active),
    )

    per_course_stmt = (
        select(Course.id, Course.code, Course.name, Program.name, func.count(Block.id))
        .join(Program, Program.id == Course.program_id)
        .outerjoin(Block, (Block.course_id == Course.id) & Block.archived_at.is_(None))
        .where(Course.archived_at.is_(None))
        .group_by(Course.id, Program.name)
    )
    per_course = sorted(
        (
            BlocksPerCourse(course_id=cid, code=code, name=name, program_name=pname, count=n)
            for cid, code, name, pname, n in (await db.execute(per_course_stmt)).all()
        ),
        key=lambda c: (-c.count, c.code),
    )

    # Blocks of the workspace term's semester type, as the engine would take them.
    block_stmt = select(Block.course_id, Block.headcount).where(
        Block.archived_at.is_(None), Block.is_active
    )
    if term is not None:
        block_stmt = block_stmt.where(Block.semester_type_id == term.semester_type_id)
    term_blocks = (await db.execute(block_stmt)).all()
    configured = [cid for cid, headcount in term_blocks if headcount is not None and headcount > 0]
    unconfigured = len(term_blocks) - len(configured)

    curriculum_rows = await _count(db, Curriculum)
    with_curriculum = set(
        (
            await db.execute(
                select(CurriculumVersion.course_id)
                .distinct()
                .join(Curriculum, Curriculum.version_id == CurriculumVersion.id)
                .where(CurriculumVersion.archived_at.is_(None), Curriculum.archived_at.is_(None))
            )
        ).scalars()
    )
    without_curriculum = len(set(configured) - with_curriculum)

    complete_teachers = await _count(
        db,
        Faculty,
        Faculty.is_active,
        Faculty.department_id.is_not(None),
        Faculty.employment_type_id.is_not(None),
    )
    incomplete_teachers = active.faculties - complete_teachers

    setup = [
        SetupCheck(
            key="term",
            label="Academic term",
            ok=term is not None,
            detail=term.label if term else "No term yet",
            warning=False,
        ),
        SetupCheck(
            key="buildings",
            label="Buildings",
            ok=counts.buildings > 0,
            detail=_plural(counts.buildings, "building"),
            warning=False,
        ),
        SetupCheck(
            key="rooms",
            label="Active rooms",
            ok=active.rooms > 0,
            detail=_plural(active.rooms, "active room"),
            warning=False,
        ),
        SetupCheck(
            key="departments",
            label="Departments",
            ok=active.departments > 0,
            detail=_plural(active.departments, "active department"),
            warning=False,
        ),
        SetupCheck(
            key="blocks",
            label="Configured blocks",
            ok=len(configured) > 0,
            detail=(
                f"{_plural(len(configured), 'ready block')}, "
                f"{_plural(unconfigured, 'block')} without a headcount"
                if unconfigured > 0
                else _plural(len(configured), "ready block")
            ),
            warning=len(configured) > 0 and unconfigured > 0,
        ),
        SetupCheck(
            key="subjects",
            label="Active subjects",
            ok=active.subjects > 0,
            detail=_plural(active.subjects, "active subject"),
            warning=False,
        ),
        SetupCheck(
            key="curriculum",
            label="Curriculum",
            ok=curriculum_rows > 0,
            detail=(
                f"{_plural(without_curriculum, 'course')} with blocks but no curriculum"
                if without_curriculum > 0
                else _plural(curriculum_rows, "curriculum row")
            ),
            warning=curriculum_rows > 0 and without_curriculum > 0,
        ),
        SetupCheck(
            key="faculties",
            label="Complete faculties",
            ok=complete_teachers > 0,
            detail=(
                f"{_plural(complete_teachers, 'ready teacher')}, {incomplete_teachers} incomplete"
                if incomplete_teachers > 0
                else _plural(complete_teachers, "ready teacher")
            ),
            warning=complete_teachers > 0 and incomplete_teachers > 0,
        ),
    ]

    slot_count = open_exceptions = 0
    if term is not None:
        slot_count = await _count(db, ScheduleEntry, ScheduleEntry.term_id == term.id)
        open_exceptions = await _count(
            db,
            ScheduleException,
            ScheduleException.term_id == term.id,
            ScheduleException.status == "Open",
        )
    return DashboardSummaryDto(
        counts=counts,
        active_counts=active,
        blocks_per_course=per_course,
        setup=setup,
        schedule=ScheduleSummary(
            term_id=term.id if term else None,
            slot_count=slot_count,
            open_exceptions=open_exceptions,
        ),
    )
