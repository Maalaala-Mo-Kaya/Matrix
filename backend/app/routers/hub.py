from fastapi import APIRouter, Depends

from app.core.deps import DbDep, method_permission, require_permission
from app.schemas.hub import DashboardSummaryDto, TermListDto, WorkspaceTermDto, WorkspaceTermIn
from app.services import hub as service

router = APIRouter(
    prefix="/api",
    tags=["hub"],
    dependencies=[Depends(method_permission("schedule.view", "schedule.view"))],
)


@router.get("/terms", response_model=TermListDto)
async def get_terms(db: DbDep) -> TermListDto:
    return await service.list_terms(db)


@router.put(
    "/workspace/term",
    response_model=WorkspaceTermDto,
    dependencies=[Depends(require_permission("schedule.generate"))],
)
async def put_workspace_term(body: WorkspaceTermIn, db: DbDep) -> WorkspaceTermDto:
    return await service.select_workspace_term(db, body.term_id)


@router.get("/dashboard/summary", response_model=DashboardSummaryDto)
async def get_dashboard_summary(db: DbDep) -> DashboardSummaryDto:
    return await service.dashboard_summary(db)
