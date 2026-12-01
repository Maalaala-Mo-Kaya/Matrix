from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

from app.config import settings
from app.core.deps import SESSION_COOKIE, DbDep, SessionDep, find_session
from app.core.errors import ApiProblem, envelope
from app.schemas.auth import (
    ChangePasswordIn,
    LoginIn,
    OkOut,
    QuestionOut,
    QuestionsIn,
    QuestionsOut,
    QuestionsSavedOut,
    ResetIn,
    SessionOut,
    ThemeIn,
    VerifyIn,
    VerifyOut,
)
from app.schemas.base import iso
from app.services import auth as service

router = APIRouter(prefix="/api", tags=["auth"])

COOKIE_PARAMS = {
    "path": "/",
    "httponly": True,
    "samesite": "strict",
    "secure": settings.cookie_secure,
}


def _theme(value: str | None) -> Literal["system", "light", "dark"] | None:
    return value if value in ("system", "light", "dark") else None  # type: ignore[return-value]


@router.get("/auth/session", response_model=SessionOut)
async def get_session(request: Request, db: DbDep) -> SessionOut:
    session = await find_session(db, request)
    admin = await service.get_admin(db)
    return SessionOut(
        authenticated=session is not None, theme=_theme(admin.theme if admin else None)
    )


@router.post("/auth/login")
async def login(body: LoginIn, db: DbDep) -> Response:
    ttl = timedelta(hours=settings.session_ttl_hours)
    result = await service.login(db, body.password, ttl)
    # Failures are returned (not raised) so the failure counter commits with the request.
    if result.retry_after is not None:
        return envelope(429, f"Too many attempts. Try again in {result.retry_after} seconds.")
    if result.token is None:
        return JSONResponse({"ok": False, "code": "E1.1"}, status_code=401)
    response = JSONResponse({"ok": True})
    response.set_cookie(
        SESSION_COOKIE,
        result.token,
        max_age=int(ttl.total_seconds()),
        **COOKIE_PARAMS,  # type: ignore[arg-type]
    )
    return response


@router.post("/auth/logout", status_code=204)
async def logout(request: Request, db: DbDep) -> Response:
    await service.logout(db, request.cookies.get(SESSION_COOKIE))
    response = Response(status_code=204)
    response.set_cookie(SESSION_COOKIE, "", max_age=0, **COOKIE_PARAMS)  # type: ignore[arg-type]
    return response


@router.get("/auth/recovery/questions", response_model=QuestionsOut)
async def get_questions(db: DbDep) -> QuestionsOut:
    questions, locked_until = await service.recovery_view(db)
    return QuestionsOut(
        questions=[QuestionOut(id=str(q.id), text=q.text) for q in questions],
        locked_until=locked_until,
    )


@router.put("/auth/recovery/questions", response_model=QuestionsSavedOut)
async def put_questions(body: QuestionsIn, db: DbDep, _: SessionDep) -> QuestionsSavedOut:
    rows = await service.replace_questions(db, body.questions)
    return QuestionsSavedOut(questions=[QuestionOut(id=str(q.id), text=q.text) for q in rows])


@router.post("/auth/recovery/verify", response_model=VerifyOut)
async def verify(body: VerifyIn, db: DbDep) -> Response:
    given = {a.id: a.answer for a in body.answers}
    result = await service.verify_answers(db, given)
    if result.reset_token is not None:
        return JSONResponse({"ok": True, "resetToken": result.reset_token})
    return JSONResponse(
        {
            "ok": False,
            "attemptsLeft": result.attempts_left,
            "lockedUntil": iso(result.locked_until) if result.locked_until else None,
        },
        status_code=401,
    )


@router.post("/auth/recovery/reset", response_model=OkOut)
async def reset(body: ResetIn, db: DbDep) -> OkOut:
    problem = await service.reset_password(db, body.reset_token, body.new_password)
    if problem is not None:
        raise ApiProblem(400, problem)  # nothing was written, so the rollback is harmless
    return OkOut()


@router.put("/auth/password", status_code=204)
async def change_password(body: ChangePasswordIn, db: DbDep, session: SessionDep) -> Response:
    result = await service.change_password(
        db, session.token_hash, body.current_password, body.new_password
    )
    # Failures are returned (not raised) so the failure counter commits with the request.
    if result.retry_after is not None:
        return envelope(429, f"Too many attempts. Try again in {result.retry_after} seconds.")
    if not result.ok:
        return envelope(400, result.message or "Request failed.", result.field)
    return Response(status_code=204)


@router.put("/preferences/theme", status_code=204)
async def put_theme(body: ThemeIn, db: DbDep, _: SessionDep) -> Response:
    admin = await service.get_admin(db)
    if admin is not None:
        admin.theme = body.theme
    return Response(status_code=204)
