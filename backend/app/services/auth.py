import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select, update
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
from app.models.auth import ResetToken, SecurityQuestion, Session, User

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


async def find_user(db: AsyncSession, username: str, *, lock: bool = False) -> User | None:
    """The live user with this username (any letter case), or None."""
    stmt = select(User).where(
        func.lower(User.username) == username.strip().lower(), User.archived_at.is_(None)
    )
    if lock:
        stmt = stmt.with_for_update()
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_user(db: AsyncSession, user_id: uuid.UUID, *, lock: bool = False) -> User | None:
    stmt = select(User).where(User.id == user_id, User.archived_at.is_(None))
    if lock:
        stmt = stmt.with_for_update()
    return (await db.execute(stmt)).scalar_one_or_none()


async def live_questions(db: AsyncSession, user_id: uuid.UUID) -> list[SecurityQuestion]:
    stmt = (
        select(SecurityQuestion)
        .where(SecurityQuestion.user_id == user_id, SecurityQuestion.archived_at.is_(None))
        .order_by(SecurityQuestion.position)
    )
    return list((await db.execute(stmt)).scalars())


# ---------- login ----------

# Checked when the username is unknown, so a wrong user costs the same time as a wrong password.
_DUMMY_HASH: str | None = None


async def _burn_time(password: str) -> None:
    global _DUMMY_HASH
    if _DUMMY_HASH is None:
        _DUMMY_HASH = await hash_secret(new_token())
    await verify_secret(_DUMMY_HASH, password)


def _login_wait(user: User, now: datetime) -> int | None:
    """Seconds left on the login backoff, or None when not throttled."""
    if user.login_blocked_until is not None and user.login_blocked_until > now:
        return int((user.login_blocked_until - now).total_seconds()) + 1
    return None


def _register_login_failure(user: User, now: datetime) -> None:
    failures = min(user.login_failures + 1, 1000)
    user.login_failures = failures
    if failures >= MAX_LOGIN_FAILURES:
        delay = min(
            LOGIN_BACKOFF_BASE_S * 2 ** (failures - MAX_LOGIN_FAILURES), LOGIN_BACKOFF_CAP_S
        )
        user.login_blocked_until = now + timedelta(seconds=delay)


@dataclass(frozen=True)
class LoginResult:
    token: str | None = None
    retry_after: int | None = None  # seconds, set when throttled


async def login(db: AsyncSession, username: str, password: str, ttl: timedelta) -> LoginResult:
    """Token on success, `retry_after` when throttled, an empty result on a wrong login."""
    user = await find_user(db, username, lock=True)
    if user is None or not user.is_active:
        await _burn_time(password)
        return LoginResult()
    now = utcnow()
    wait = _login_wait(user, now)
    if wait is not None:
        return LoginResult(retry_after=wait)

    if not await verify_secret(user.password_hash, password):
        _register_login_failure(user, now)
        return LoginResult()

    user.login_failures = 0
    user.login_blocked_until = None
    token = new_token()
    db.add(Session(token_hash=sha256_hex(token), user_id=user.id, expires_at=now + ttl))
    return LoginResult(token=token)


async def logout(db: AsyncSession, cookie_token: str | None) -> None:
    if not cookie_token:
        return
    await db.execute(
        update(Session)
        .where(Session.token_hash == sha256_hex(cookie_token), Session.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


async def revoke_reset_tokens(db: AsyncSession, user_id: uuid.UUID, now: datetime) -> None:
    await db.execute(
        update(ResetToken)
        .where(
            ResetToken.user_id == user_id,
            ResetToken.used_at.is_(None),
            ResetToken.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )


@dataclass(frozen=True)
class ChangePasswordResult:
    ok: bool = False
    retry_after: int | None = None  # seconds, set when throttled
    field: str | None = None
    message: str | None = None


async def change_password(
    db: AsyncSession,
    user_id: uuid.UUID,
    keep_token_hash: str,
    current_password: str,
    new_password: str,
) -> ChangePasswordResult:
    """Change this user's password; wrong current passwords share the login failure counter."""
    user = await get_user(db, user_id, lock=True)
    if user is None:
        return ChangePasswordResult(field="current_password", message=WRONG_PASSWORD)
    now = utcnow()
    wait = _login_wait(user, now)
    if wait is not None:
        return ChangePasswordResult(retry_after=wait)
    if not await verify_secret(user.password_hash, current_password):
        _register_login_failure(user, now)
        return ChangePasswordResult(field="current_password", message=WRONG_PASSWORD)
    problem = password_problem(new_password)
    if problem:
        return ChangePasswordResult(field="new_password", message=problem)
    if new_password == current_password:
        return ChangePasswordResult(field="new_password", message=SAME_PASSWORD)

    user.password_hash = await hash_secret(new_password)
    user.password_changed_at = now
    user.login_failures = 0
    user.login_blocked_until = None
    await revoke_reset_tokens(db, user.id, now)
    await db.execute(
        update(Session)
        .where(
            Session.user_id == user.id,
            Session.revoked_at.is_(None),
            Session.token_hash != keep_token_hash,
        )
        .values(revoked_at=now)
    )
    return ChangePasswordResult(ok=True)


# ---------- recovery ----------


async def recovery_view(
    db: AsyncSession, username: str
) -> tuple[list[SecurityQuestion], datetime | None]:
    """Pure read: an expired lock reads as None. An unknown username reads as no questions."""
    user = await find_user(db, username)
    if user is None or not user.is_active:
        return [], None
    locked = user.recovery_locked_until
    if locked is not None and locked <= utcnow():
        locked = None
    return await live_questions(db, user.id), locked


@dataclass(frozen=True)
class VerifyResult:
    reset_token: str | None = None
    attempts_left: int = 0
    locked_until: datetime | None = None


async def verify_answers(db: AsyncSession, username: str, given: dict[str, str]) -> VerifyResult:
    user = await find_user(db, username, lock=True)
    if user is None or not user.is_active:
        await _burn_time("-")
        return VerifyResult(attempts_left=MAX_RECOVERY_ATTEMPTS - 1)
    now = utcnow()
    if user.recovery_locked_until is not None and user.recovery_locked_until <= now:
        user.recovery_locked_until = None
        user.recovery_attempts = 0
    if user.recovery_locked_until is not None:
        return VerifyResult(locked_until=user.recovery_locked_until)

    questions = await live_questions(db, user.id)
    # Check every answer, never short-circuit, so timing does not reveal which one failed.
    checks = [
        await verify_secret(q.answer_hash, normalize_answer(given.get(str(q.id), "")))
        for q in questions
    ]
    if questions and all(checks):
        user.recovery_attempts = 0
        await revoke_reset_tokens(db, user.id, now)
        token = new_token()
        db.add(
            ResetToken(
                token_hash=sha256_hex(token), user_id=user.id, expires_at=now + RESET_TOKEN_TTL
            )
        )
        return VerifyResult(reset_token=token)

    attempts = user.recovery_attempts + 1
    if attempts >= MAX_RECOVERY_ATTEMPTS:
        user.recovery_attempts = 0
        user.recovery_locked_until = now + RECOVERY_LOCK
        await revoke_reset_tokens(db, user.id, now)
        return VerifyResult(locked_until=user.recovery_locked_until)
    user.recovery_attempts = attempts
    return VerifyResult(attempts_left=MAX_RECOVERY_ATTEMPTS - attempts)


async def reset_password(db: AsyncSession, token: str, new_password: str) -> str | None:
    """An error message (400), or None on success. A weak password keeps the token."""
    now = utcnow()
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
    user = await get_user(db, row.user_id, lock=True)
    if user is None or not user.is_active:
        return RESET_INVALID
    if user.recovery_locked_until is not None and user.recovery_locked_until > now:
        return RESET_INVALID
    problem = password_problem(new_password)
    if problem:
        return problem

    user.password_hash = await hash_secret(new_password)
    user.password_changed_at = now
    user.login_failures = 0
    user.login_blocked_until = None
    row.used_at = now
    await db.execute(
        update(Session)
        .where(Session.user_id == user.id, Session.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    return None


# ---------- replace the questions ----------


def _non_empty(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


async def replace_questions(
    db: AsyncSession, user_id: uuid.UUID, items: list[Any]
) -> list[SecurityQuestion]:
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

    user = await get_user(db, user_id, lock=True)
    if user is None:
        raise ApiProblem(400, "This account no longer exists.")
    now = utcnow()
    # Archive the old live set first (the live-position index needs it out of the way).
    await db.execute(
        update(SecurityQuestion)
        .where(SecurityQuestion.user_id == user.id, SecurityQuestion.archived_at.is_(None))
        .values(archived_at=now)
    )
    rows: list[SecurityQuestion] = []
    for position, (text, answer) in enumerate(parsed, start=1):
        row = SecurityQuestion(
            id=uuid.uuid7(),
            user_id=user.id,
            position=position,
            text=text,
            answer_hash=await hash_secret(answer),
        )
        db.add(row)
        rows.append(row)
    user.recovery_attempts = 0
    user.recovery_locked_until = None
    await revoke_reset_tokens(db, user.id, now)
    await db.flush()
    return rows
