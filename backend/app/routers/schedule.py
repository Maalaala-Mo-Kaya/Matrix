from fastapi import APIRouter, Request

from app.core.deps import DbDep, SessionDep, WorkspaceTermDep
from app.schemas.problems import (
    AssignIn,
    AssignOut,
    AutoFillOut,
    FinalizeIn,
    FinalizeOut,
    ProblemsViewDto,
    ResolveOptionsDto,
)
from app.schemas.schedule import (
    GenerateIn,
    GenerateOut,
    PrerequisitesDto,
    ScheduleViewDto,
    TermSummariesDto,
    ValidateDto,
)
from app.services import problems
from app.services import schedule as service

router = APIRouter(prefix="/api/schedule", tags=["schedule"])


@router.get("", response_model=ScheduleViewDto)
async def get_schedule(db: DbDep, _: SessionDep) -> ScheduleViewDto:
    return await service.schedule_view(db)


@router.get("/prerequisites", response_model=PrerequisitesDto)
async def get_prerequisites(db: DbDep, _: SessionDep) -> PrerequisitesDto:
    return await service.prerequisites(db)


@router.post("/generate", response_model=GenerateOut)
async def post_generate(
    request: Request,
    db: DbDep,
    _: SessionDep,
    term_id: WorkspaceTermDep,
    body: GenerateIn | None = None,
) -> GenerateOut:
    confirm = body.confirm_overwrite if body else False
    request_id = getattr(request.state, "request_id", None)
    return await service.generate(db, term_id, confirm, request_id)


@router.get("/validate", response_model=ValidateDto)
async def get_validate(db: DbDep, _: SessionDep) -> ValidateDto:
    return await service.validate(db)


@router.get("/terms", response_model=TermSummariesDto)
async def get_terms(db: DbDep, _: SessionDep) -> TermSummariesDto:
    return await service.term_summaries(db)


@router.get("/problems", response_model=ProblemsViewDto)
async def get_problems(db: DbDep, _: SessionDep) -> ProblemsViewDto:
    return await problems.view(db)


@router.get("/problems/options/{kind}/{target_id}", response_model=ResolveOptionsDto)
async def get_problem_options(
    kind: str, target_id: str, db: DbDep, _: SessionDep
) -> ResolveOptionsDto:
    return await problems.options(db, kind, target_id)


@router.post("/problems/assign", response_model=AssignOut)
async def post_problem_assign(
    request: Request, body: AssignIn, db: DbDep, _: SessionDep
) -> AssignOut:
    return await problems.assign(db, body, getattr(request.state, "request_id", None))


@router.post("/problems/auto-fill", response_model=AutoFillOut)
async def post_problem_auto_fill(db: DbDep, _: SessionDep) -> AutoFillOut:
    return await problems.auto_fill(db)


@router.post("/problems/finalize", response_model=FinalizeOut)
async def post_problem_finalize(
    db: DbDep, _: SessionDep, body: FinalizeIn | None = None
) -> FinalizeOut:
    return await problems.finalize(db, body.confirm_open if body else False)
