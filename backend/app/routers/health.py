from typing import Literal

from fastapi import APIRouter
from sqlalchemy import text

from app.database import AsyncSessionLocal

router = APIRouter(tags=["health"])


@router.get("/api/health")
@router.get("/up")
async def health() -> dict[str, Literal["ok", "connected", "down"]]:
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
    except Exception:
        return {"status": "ok", "db": "down"}
    return {"status": "ok", "db": "connected"}
