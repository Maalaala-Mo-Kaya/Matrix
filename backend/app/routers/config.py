from typing import Any

from fastapi import APIRouter, Depends, Request

from app.core.deps import DbDep, require_session
from app.services import config as service
from app.services import config_special as special

# Order matters: the fixed paths (lookups, programs, unit-rules, room-types, and B2b's
# `blocks/bulk` and friends) must be declared before the generic `/{res}` routes.
router = APIRouter(prefix="/api/config", tags=["config"], dependencies=[Depends(require_session)])

OptionalBody = dict[str, Any] | None


@router.get("/lookups")
async def get_lookups(db: DbDep) -> dict[str, Any]:
    return await special.lookups(db)


@router.put("/programs/{program_id}")
async def put_program(program_id: str, body: OptionalBody, db: DbDep) -> dict[str, Any]:
    return await special.update_program(db, program_id, body or {})


@router.get("/unit-rules")
async def get_unit_rules(db: DbDep) -> dict[str, Any]:
    return await special.get_unit_rules(db)


@router.put("/unit-rules")
async def put_unit_rules(body: OptionalBody, db: DbDep) -> dict[str, Any]:
    return await special.update_unit_rules(db, body or {})


@router.post("/room-types", status_code=201)
async def post_room_type(body: OptionalBody, db: DbDep) -> dict[str, Any]:
    return await special.create_room_type(db, body or {})


@router.get("/{res}")
async def list_rows(res: str, db: DbDep) -> dict[str, Any]:
    return await service.list_rows(db, res)


@router.post("/{res}", status_code=201)
async def create_row(res: str, body: OptionalBody, request: Request, db: DbDep) -> dict[str, Any]:
    return await service.create_row(db, res, body or {}, request.state.request_id)


@router.put("/{res}/{row_id}")
async def update_row(
    res: str, row_id: str, body: OptionalBody, request: Request, db: DbDep
) -> dict[str, Any]:
    return await service.update_row(db, res, row_id, body or {}, request.state.request_id)


@router.delete("/{res}/{row_id}", status_code=204)
async def archive_row(res: str, row_id: str, request: Request, db: DbDep) -> None:
    await service.archive_row(db, res, row_id, request.state.request_id)


@router.post("/{res}/{row_id}/active")
async def post_active(res: str, row_id: str, body: OptionalBody, db: DbDep) -> dict[str, Any]:
    return await service.set_active(db, res, row_id, (body or {}).get("active") is True)


@router.get("/{res}/{row_id}/usage")
async def get_usage(res: str, row_id: str, db: DbDep) -> dict[str, Any]:
    return await service.usage_of(db, res, row_id)
