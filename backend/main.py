from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.gzip import GZipMiddleware

from app.config import settings
from app.core.errors import register_exception_handlers
from app.core.middleware import (
    BodyLimitMiddleware,
    OriginCheckMiddleware,
    RequestContextMiddleware,
)
from app.database import engine
from app.routers import auth, config, health, hub, schedule


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="Sched Matrix API", lifespan=lifespan)
    # Last added is outermost. Request context wraps the guards so every reply gets headers.
    app.add_middleware(BodyLimitMiddleware)
    app.add_middleware(
        OriginCheckMiddleware, allowed_origins=settings.allowed_origins, dev=settings.env == "dev"
    )
    app.add_middleware(RequestContextMiddleware)
    # Outermost: compresses big replies (GET /api/schedule); X-Request-ID is already set by then.
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    register_exception_handlers(app)
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(hub.router)
    app.include_router(config.router)
    app.include_router(schedule.router)
    return app


app = create_app()
