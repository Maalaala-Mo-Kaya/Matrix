from fastapi import APIRouter

from app.core.deps import DbDep, SessionDep
from app.schemas.hub import DashboardSummaryDto, TermListDto, WorkspaceTermDto, WorkspaceTermIn
from app.services import hub as service

router = APIRouter(prefix="/api", tags=["hub"])


@router.get("/terms", response_model=TermListDto)
async def get_terms(db: DbDep, _: SessionDep) -> TermListDto:
    return await service.list_terms(db)


@router.put("/workspace/term", response_model=WorkspaceTermDto)
async def put_workspace_term(body: WorkspaceTermIn, db: DbDep, _: SessionDep) -> WorkspaceTermDto:
    return await service.select_workspace_term(db, body.term_id)


@router.get("/dashboard/summary", response_model=DashboardSummaryDto)
async def get_dashboard_summary(db: DbDep, _: SessionDep) -> DashboardSummaryDto:
    return await service.dashboard_summary(db)
