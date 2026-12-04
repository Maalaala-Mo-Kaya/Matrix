import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile

from app.core.deps import DbDep, method_permission
from app.schemas.bulk import CheckResult, ImportResult
from app.schemas.tesda import DepartOut
from app.services import bulk, departure, prospectus
from app.services import config as service
from app.services import config_academic as academic
from app.services import config_special as special
from app.services import config_staff as staff
from app.services.tesda import with_placement

# Order matters: the fixed paths (lookups, programs, unit-rules, room-types, and B2b's
# `blocks/bulk` and friends) must be declared before the generic `/{res}` routes.
router = APIRouter(
    prefix="/api/config",
    tags=["config"],
    dependencies=[Depends(method_permission("config.view", "config.write"))],
)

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


@router.post("/blocks/bulk", status_code=201)
async def post_blocks_bulk(body: OptionalBody, request: Request, db: DbDep) -> dict[str, Any]:
    made = await academic.create_several_blocks(db, body or {})
    return await with_placement(db, "blocks", made, uuid.UUID(request.state.request_id))


@router.post("/room-priority-rules/bulk", status_code=201)
async def post_rules_bulk(body: OptionalBody, db: DbDep) -> dict[str, Any]:
    return await staff.create_priority_rules(db, body or {})


@router.post("/bulk/curriculum/check")
async def post_bulk_curriculum_check(body: OptionalBody, db: DbDep) -> CheckResult:
    return await bulk.check_curriculum(db, body or {})


@router.post("/bulk/curriculum/ocr")
async def post_bulk_curriculum_ocr(
    db: DbDep, file: Annotated[UploadFile, File()], course_id: Annotated[str, Form()] = ""
) -> dict[str, Any]:
    """Read a prospectus photo into staged rows (nothing is saved)."""
    data = await file.read(prospectus.MAX_BYTES + 1)
    return await prospectus.read_photo(db, course_id, data, file.content_type)


@router.post("/bulk/curriculum/import")
async def post_bulk_curriculum_import(body: OptionalBody, db: DbDep) -> ImportResult:
    return await bulk.import_curriculum(db, body or {})


@router.post("/bulk/faculty/check")
async def post_bulk_faculty_check(body: OptionalBody, db: DbDep) -> CheckResult:
    return await bulk.check_faculty(db, body or {})


@router.post("/bulk/faculty/import")
async def post_bulk_faculty_import(body: OptionalBody, db: DbDep) -> ImportResult:
    return await bulk.import_faculty(db, body or {})


@router.post("/faculties/{faculty_id}/depart")
async def post_depart(faculty_id: str, body: OptionalBody, db: DbDep) -> DepartOut:
    return await departure.depart_faculty(db, faculty_id, body or {})


@router.get("/subjects/{subject_id}/priority")
async def get_priority(subject_id: str, db: DbDep) -> dict[str, Any]:
    return await staff.get_teacher_priority(db, subject_id)


@router.put("/subjects/{subject_id}/priority")
async def put_priority(
    subject_id: str, body: OptionalBody, request: Request, db: DbDep
) -> dict[str, Any]:
    return await staff.set_teacher_priority(db, subject_id, body or {}, request.state.request_id)


@router.get("/courses/{course_id}/curriculum")
async def get_curriculum(course_id: str, db: DbDep) -> dict[str, Any]:
    return await staff.get_curriculum(db, course_id)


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
async def post_active(
    res: str, row_id: str, body: OptionalBody, request: Request, db: DbDep
) -> dict[str, Any]:
    active = (body or {}).get("active") is True
    return await service.set_active(db, res, row_id, active, request.state.request_id)


@router.get("/{res}/{row_id}/usage")
async def get_usage(res: str, row_id: str, db: DbDep) -> dict[str, Any]:
    return await service.usage_of(db, res, row_id)
