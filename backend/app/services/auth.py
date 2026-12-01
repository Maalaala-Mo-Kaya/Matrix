import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.core.security import (
    hash_secret,
    new_token,
    normalize_answer,
    password_problem,
    sha256_hex,
    utcnow,
    verify_secret,
)
from app.models.auth import AdminAccount, ResetToken, SecurityQuestion, Session

MAX_LOGIN_FAILURES = 5
LOGIN_BACKOFF_BASE_S = 30
LOGIN_BACKOFF_CAP_S = 15 * 60
MAX_RECOVERY_ATTEMPTS = 3
RECOVERY_LOCK = timedelta(minutes=5)
RESET_TOKEN_TTL = timedelta(minutes=10)
MIN_QUESTIONS, MAX_QUESTIONS = 1, 5
WRONG_PASSWORD = "Incorrect password."
SAME_PASSWORD = "Choose a password different from the current one."
RESET_INVALID = "This reset link is no longer valid. Start again."


async def get_admin(db: AsyncSession, *, lock: bool = False) -> AdminAccount | None:
    stmt = select(AdminAccount).where(AdminAccount.id == 1)
    if lock:
        stmt = stmt.with_for_update()
    return (await db.execute(stmt)).scalar_one_or_none()


async def live_questions(db: AsyncSession) -> list[SecurityQuestion]:
    stmt = (
        select(SecurityQuestion)
        .where(SecurityQuestion.archived_at.is_(None))
        .order_by(SecurityQuestion.position)
    )
    return list((await db.execute(stmt)).scalars())


# ---------- login ----------


def _login_wait(admin: AdminAccount, now: datetime) -> int | None:
    """Seconds left on the login backoff, or None when not throttled."""
    if admin.login_blocked_until is not None and admin.login_blocked_until > now:
        return int((admin.login_blocked_until - now).total_seconds()) + 1
    return None


def _register_login_failure(admin: AdminAccount, now: datetime) -> None:
    failures = min(admin.login_failures + 1, 1000)
    admin.login_failures = failures
    if failures >= MAX_LOGIN_FAILURES:
        delay = min(
            LOGIN_BACKOFF_BASE_S * 2 ** (failures - MAX_LOGIN_FAILURES), LOGIN_BACKOFF_CAP_S
        )
        admin.login_blocked_until = now + timedelta(seconds=delay)


@dataclass(frozen=True)
class LoginResult:
    token: str | None = None
    retry_after: int | None = None  # seconds, set when throttled


async def login(db: AsyncSession, password: str, ttl: timedelta) -> LoginResult:
    """Token on success, `retry_after` when throttled, an empty result on a wrong password."""
    admin = await get_admin(db, lock=True)
    if admin is None:
        return LoginResult()
    now = utcnow()
    wait = _login_wait(admin, now)
    if wait is not None:
        return LoginResult(retry_after=wait)

    if not await verify_secret(admin.password_hash, password):
        _register_login_failure(admin, now)
        return LoginResult()

    admin.login_failures = 0
    admin.login_blocked_until = None
    token = new_token()
    db.add(Session(token_hash=sha256_hex(token), expires_at=now + ttl))
    return LoginResult(token=token)


async def logout(db: AsyncSession, cookie_token: str | None) -> None:
    if not cookie_token:
        return
    await db.execute(
        update(Session)
        .where(Session.token_hash == sha256_hex(cookie_token), Session.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


async def revoke_reset_tokens(db: AsyncSession, now: datetime) -> None:
    await db.execute(
        update(ResetToken)
        .where(ResetToken.used_at.is_(None), ResetToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


@dataclass(frozen=True)
class ChangePasswordResult:
    ok: bool = False
    retry_after: int | None = None  # seconds, set when throttled
    field: str | None = None
    message: str | None = None


async def change_password(
    db: AsyncSession, keep_token_hash: str, current_password: str, new_password: str
) -> ChangePasswordResult:
    """Change the admin password; wrong current passwords share the login failure counter."""
    admin = await get_admin(db, lock=True)
    if admin is None:
        return ChangePasswordResult(field="current_password", message=WRONG_PASSWORD)
    now = utcnow()
    wait = _login_wait(admin, now)
    if wait is not None:
        return ChangePasswordResult(retry_after=wait)
    if not await verify_secret(admin.password_hash, current_password):
        _register_login_failure(admin, now)
        return ChangePasswordResult(field="current_password", message=WRONG_PASSWORD)
    problem = password_problem(new_password)
    if problem:
        return ChangePasswordResult(field="new_password", message=problem)
    if new_password == current_password:
        return ChangePasswordResult(field="new_password", message=SAME_PASSWORD)

    admin.password_hash = await hash_secret(new_password)
    admin.password_changed_at = now
    admin.login_failures = 0
    admin.login_blocked_until = None
    await revoke_reset_tokens(db, now)
    await db.execute(
        update(Session)
        .where(Session.revoked_at.is_(None), Session.token_hash != keep_token_hash)
        .values(revoked_at=now)
    )
    return ChangePasswordResult(ok=True)


# ---------- recovery ----------


async def recovery_view(db: AsyncSession) -> tuple[list[SecurityQuestion], datetime | None]:
    """Pure read: an expired lock reads as None."""
    admin = await get_admin(db)
    locked = admin.recovery_locked_until if admin else None
    if locked is not None and locked <= utcnow():
        locked = None
    return await live_questions(db), locked


@dataclass(frozen=True)
class VerifyResult:
    reset_token: str | None = None
    attempts_left: int = 0
    locked_until: datetime | None = None


async def verify_answers(db: AsyncSession, given: dict[str, str]) -> VerifyResult:
    admin = await get_admin(db, lock=True)
    if admin is None:
        return VerifyResult()
    now = utcnow()
    if admin.recovery_locked_until is not None and admin.recovery_locked_until <= now:
        admin.recovery_locked_until = None
        admin.recovery_attempts = 0
    if admin.recovery_locked_until is not None:
        return VerifyResult(locked_until=admin.recovery_locked_until)

    questions = await live_questions(db)
    # Check every answer, never short-circuit, so timing does not reveal which one failed.
    checks = [
        await verify_secret(q.answer_hash, normalize_answer(given.get(str(q.id), "")))
        for q in questions
    ]
    if questions and all(checks):
        admin.recovery_attempts = 0
        await revoke_reset_tokens(db, now)
        token = new_token()
        db.add(ResetToken(token_hash=sha256_hex(token), expires_at=now + RESET_TOKEN_TTL))
        return VerifyResult(reset_token=token)

    attempts = admin.recovery_attempts + 1
    if attempts >= MAX_RECOVERY_ATTEMPTS:
        admin.recovery_attempts = 0
        admin.recovery_locked_until = now + RECOVERY_LOCK
        await revoke_reset_tokens(db, now)
        return VerifyResult(locked_until=admin.recovery_locked_until)
    admin.recovery_attempts = attempts
    return VerifyResult(attempts_left=MAX_RECOVERY_ATTEMPTS - attempts)


async def reset_password(db: AsyncSession, token: str, new_password: str) -> str | None:
    """An error message (400), or None on success. A weak password keeps the token."""
    admin = await get_admin(db, lock=True)
    if admin is None:
        return RESET_INVALID
    now = utcnow()
    if admin.recovery_locked_until is not None and admin.recovery_locked_until > now:
        return RESET_INVALID
    row = (
        await db.execute(
            select(ResetToken)
            .where(
                ResetToken.token_hash == sha256_hex(token),
                ResetToken.used_at.is_(None),
                ResetToken.revoked_at.is_(None),
                ResetToken.expires_at > now,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()
    if row is None:
        return RESET_INVALID
    problem = password_problem(new_password)
    if problem:
        return problem

    admin.password_hash = await hash_secret(new_password)
    admin.password_changed_at = now
    admin.login_failures = 0
    admin.login_blocked_until = None
    row.used_at = now
    await db.execute(update(Session).where(Session.revoked_at.is_(None)).values(revoked_at=now))
    return None


# ---------- replace the questions ----------


def _non_empty(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


async def replace_questions(db: AsyncSession, items: list[Any]) -> list[SecurityQuestion]:
    if not MIN_QUESTIONS <= len(items) <= MAX_QUESTIONS:
        raise ApiProblem(400, f"Provide between {MIN_QUESTIONS} and {MAX_QUESTIONS} questions.")

    parsed: list[tuple[str, str]] = []
    seen: set[str] = set()
    for item in items:
        if (
            not isinstance(item, dict)
            or not _non_empty(item.get("text"))
            or not _non_empty(item.get("answer"))
        ):
            raise ApiProblem(400, 'Every question needs a non-empty "text" and "answer".')
        if item.get("id") is not None:
            if not _non_empty(item["id"]):
                raise ApiProblem(400, '"id" must be a non-empty string.')
            ident = item["id"].strip()
            if ident in seen:
                raise ApiProblem(400, f'Duplicate question id "{ident}".')
            seen.add(ident)
        parsed.append((item["text"].strip(), normalize_answer(item["answer"])))

    admin = await get_admin(db, lock=True)
    if admin is None:
        raise ApiProblem(400, "No admin account exists.")
    now = utcnow()
    # Archive the old live set first (the live-position index needs it out of the way).
    await db.execute(
        update(SecurityQuestion)
        .where(SecurityQuestion.archived_at.is_(None))
        .values(archived_at=now)
    )
    rows: list[SecurityQuestion] = []
    for position, (text, answer) in enumerate(parsed, start=1):
        row = SecurityQuestion(
            id=uuid.uuid7(),
            position=position,
            text=text,
            answer_hash=await hash_secret(answer),
        )
        db.add(row)
        rows.append(row)
    admin.recovery_attempts = 0
    admin.recovery_locked_until = None
    await revoke_reset_tokens(db, now)
    await db.flush()
    return rows
