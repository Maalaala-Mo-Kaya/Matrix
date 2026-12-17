from fastapi import APIRouter, Depends, Request

from app.core.deps import DbDep, WorkspaceTermDep, method_permission, require_permission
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
    CapacityDto,
    GenerateIn,
    GenerateOut,
    PrerequisitesDto,
    ScheduleViewDto,
    TermSummariesDto,
    ValidateDto,
)
from app.services.schedule import problems, service

router = APIRouter(
    prefix="/api/schedule",
    tags=["schedule"],
    dependencies=[Depends(method_permission("schedule.view", "schedule.view"))],
)
GENERATE = [Depends(require_permission("schedule.generate"))]
RESOLVE = [Depends(require_permission("problems.resolve"))]


@router.get("", response_model=ScheduleViewDto)
async def get_schedule(db: DbDep) -> ScheduleViewDto:
    return await service.schedule_view(db)


@router.get("/prerequisites", response_model=PrerequisitesDto)
async def get_prerequisites(db: DbDep) -> PrerequisitesDto:
    return await service.prerequisites(db)


@router.get("/capacity", response_model=CapacityDto | None)
async def get_capacity(db: DbDep) -> CapacityDto | None:
    return await service.capacity(db)


@router.post("/generate", response_model=GenerateOut, dependencies=GENERATE)
async def post_generate(
    request: Request,
    db: DbDep,
    term_id: WorkspaceTermDep,
    body: GenerateIn | None = None,
) -> GenerateOut:
    confirm = body.confirm_overwrite if body else False
    request_id = getattr(request.state, "request_id", None)
    return await service.generate(db, term_id, confirm, request_id)


@router.get("/validate", response_model=ValidateDto)
async def get_validate(db: DbDep) -> ValidateDto:
    return await service.validate(db)


@router.get("/terms", response_model=TermSummariesDto)
async def get_terms(db: DbDep) -> TermSummariesDto:
    return await service.term_summaries(db)


@router.get("/problems", response_model=ProblemsViewDto)
async def get_problems(db: DbDep) -> ProblemsViewDto:
    return await problems.view(db)


@router.get("/problems/options/{kind}/{target_id}", response_model=ResolveOptionsDto)
async def get_problem_options(kind: str, target_id: str, db: DbDep) -> ResolveOptionsDto:
    return await problems.options(db, kind, target_id)


@router.post("/problems/assign", response_model=AssignOut, dependencies=RESOLVE)
async def post_problem_assign(request: Request, body: AssignIn, db: DbDep) -> AssignOut:
    return await problems.assign(db, body, getattr(request.state, "request_id", None))


@router.post("/problems/auto-fill", response_model=AutoFillOut, dependencies=RESOLVE)
async def post_problem_auto_fill(db: DbDep) -> AutoFillOut:
    return await problems.auto_fill(db)


@router.post("/problems/finalize", response_model=FinalizeOut, dependencies=RESOLVE)
async def post_problem_finalize(db: DbDep, body: FinalizeIn | None = None) -> FinalizeOut:
    return await problems.finalize(db, body.confirm_open if body else False)
