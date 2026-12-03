import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.core.security import sha256_hex, utcnow
from app.database import get_db
from app.models.auth import Permission, Role, RolePermission, Session, User
from app.services.hub import workspace_term_id

SESSION_COOKIE = "matrix_session"
LAST_SEEN_INTERVAL = timedelta(minutes=5)

# scope="function": the transaction commits when the endpoint returns, BEFORE the response is
# sent. With the default request scope the commit ran after the response, so a client's next
# request (e.g. right after login) could arrive before the data was visible.
DbDep = Annotated[AsyncSession, Depends(get_db, scope="function")]


async def find_session(db: AsyncSession, request: Request) -> Session | None:
    """The live session for the request cookie, bumping `last_seen_at` at most every 5 min."""
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    now = utcnow()
    row = (
        await db.execute(
            select(Session).where(
                Session.token_hash == sha256_hex(token),
                Session.revoked_at.is_(None),
                Session.expires_at > now,
            )
        )
    ).scalar_one_or_none()
    if row is not None and now - row.last_seen_at > LAST_SEEN_INTERVAL:
        await db.execute(
            update(Session).where(Session.token_hash == row.token_hash).values(last_seen_at=now)
        )
    return row


async def require_session(request: Request, db: DbDep) -> Session:
    session = await find_session(db, request)
    if session is None:
        raise ApiProblem(401, "Not authenticated")
    return session


SessionDep = Annotated[Session, Depends(require_session)]


@dataclass(frozen=True)
class CurrentUser:
    """The signed-in user, their role and what the role allows (read once per request)."""

    id: uuid.UUID
    username: str
    display_name: str
    role: str
    permissions: frozenset[str]
    token_hash: str


async def find_user(db: AsyncSession, request: Request) -> tuple[CurrentUser, User] | None:
    """The signed-in user for the request cookie, or None."""
    session = await find_session(db, request)
    if session is None:
        return None
    row = (
        await db.execute(
            select(User, Role.name)
            .join(Role, Role.id == User.role_id)
            .where(
                User.id == session.user_id,
                User.archived_at.is_(None),
                User.is_active.is_(True),
                Role.archived_at.is_(None),
                Role.is_active.is_(True),
            )
        )
    ).first()
    if row is None:
        return None
    user, role_name = row
    codes = (
        await db.execute(
            select(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .where(
                RolePermission.role_id == user.role_id,
                RolePermission.archived_at.is_(None),
                Permission.archived_at.is_(None),
            )
        )
    ).scalars()
    current = CurrentUser(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        role=role_name,
        permissions=frozenset(codes),
        token_hash=session.token_hash,
    )
    return current, user


async def require_user(request: Request, db: DbDep) -> CurrentUser:
    found = await find_user(db, request)
    if found is None:
        raise ApiProblem(401, "Not authenticated")
    return found[0]


UserDep = Annotated[CurrentUser, Depends(require_user)]


def require_permission(*codes: str) -> Callable[[CurrentUser], Awaitable[CurrentUser]]:
    """A dependency that allows the request only when the role holds every code."""

    async def check(user: UserDep) -> CurrentUser:
        if not set(codes) <= user.permissions:
            raise ApiProblem(403, "Your role does not allow this.")
        return user

    return check


def method_permission(read: str, write: str) -> Callable[[Request, CurrentUser], Awaitable[None]]:
    """Reads need `read`, every other method needs `write` (for a whole router)."""

    async def check(request: Request, user: UserDep) -> None:
        needed = read if request.method in ("GET", "HEAD") else write
        if needed not in user.permissions:
            raise ApiProblem(403, "Your role does not allow this.")

    return check


async def workspace_term(db: DbDep) -> uuid.UUID | None:
    """Id of the term the global term bar points at (newest term when none is stored)."""
    return await workspace_term_id(db)


WorkspaceTermDep = Annotated[uuid.UUID | None, Depends(workspace_term)]
