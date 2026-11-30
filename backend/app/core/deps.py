import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiProblem
from app.core.security import sha256_hex, utcnow
from app.database import get_db
from app.models.auth import Session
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


async def workspace_term(db: DbDep) -> uuid.UUID | None:
    """Id of the term the global term bar points at (newest term when none is stored)."""
    return await workspace_term_id(db)


WorkspaceTermDep = Annotated[uuid.UUID | None, Depends(workspace_term)]
