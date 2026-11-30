import logging
from typing import Any, cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("app.errors")


class ApiProblem(Exception):  # noqa: N818 - name fixed by the API contract
    def __init__(
        self,
        status: int,
        message: str,
        field: str | None = None,
        code: str | None = None,
        **extra: Any,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.message = message
        self.field = field
        self.code = code
        self.extra = extra


def envelope(
    status: int,
    message: str,
    field: str | None = None,
    code: str | None = None,
    **extra: Any,
) -> JSONResponse:
    body: dict[str, Any] = {"ok": False, "message": message}
    if field is not None:
        body["field"] = field
    if code is not None:
        body["code"] = code
    body.update(extra)
    return JSONResponse(body, status_code=status)


def _label(field: str) -> str:
    text = field.replace("_", " ").strip()
    return text[:1].upper() + text[1:]


def _readable(err: dict[str, Any], field: str | None) -> str:
    label = _label(field) if field else "Value"
    ctx: dict[str, Any] = err.get("ctx") or {}
    kind: str = err.get("type", "")
    if kind == "missing":
        return f"{label} is required."
    if kind in ("int_parsing", "int_type", "int_from_float"):
        return f"{label} must be a whole number."
    if kind in ("float_parsing", "float_type"):
        return f"{label} must be a number."
    if kind in ("bool_parsing", "bool_type"):
        return f"{label} must be true or false."
    if kind == "string_type":
        return f"{label} must be text."
    if kind == "string_too_short":
        return f"{label} is too short."
    if kind == "string_too_long":
        return f"{label} must be at most {ctx.get('max_length')} characters."
    if kind in ("greater_than_equal", "greater_than"):
        return f"{label} must be at least {ctx.get('ge', ctx.get('gt'))}."
    if kind in ("less_than_equal", "less_than"):
        return f"{label} must be at most {ctx.get('le', ctx.get('lt'))}."
    if kind in ("json_invalid", "model_attributes_type", "dict_type"):
        return "The request body is not valid."
    msg = str(err.get("msg", "is not valid")).removeprefix("Value error, ")
    return f"{label} {msg}" if field else msg


def _field_of(loc: tuple[Any, ...]) -> str | None:
    names = [p for p in loc if isinstance(p, str) and p not in ("body", "query", "path")]
    return names[-1] if names else None


def register_exception_handlers(app: FastAPI) -> None:
    async def api_problem(_: Request, exc: Exception) -> JSONResponse:
        p = cast(ApiProblem, exc)
        return envelope(p.status, p.message, p.field, p.code, **p.extra)

    async def validation(_: Request, exc: Exception) -> JSONResponse:
        errors = cast(RequestValidationError, exc).errors()
        if not errors:
            return envelope(400, "The request is not valid.")
        err = cast(dict[str, Any], errors[0])
        field = _field_of(tuple(err.get("loc", ())))
        return envelope(400, _readable(err, field), field)

    async def http(_: Request, exc: Exception) -> JSONResponse:
        status = cast(StarletteHTTPException, exc).status_code
        if status == 404:
            return envelope(404, "Not found.")
        if status == 405:
            return envelope(405, "Method not allowed.")
        return envelope(status, "Request failed.")

    async def unhandled(request: Request, exc: Exception) -> JSONResponse:
        # Log method, path and request id only: never the request body.
        logger.error(
            "Unhandled error on %s %s (request %s)",
            request.method,
            request.url.path,
            getattr(request.state, "request_id", None),
            exc_info=exc,
        )
        return envelope(500, "Internal error")

    app.add_exception_handler(ApiProblem, api_problem)
    app.add_exception_handler(RequestValidationError, validation)
    app.add_exception_handler(StarletteHTTPException, http)
    app.add_exception_handler(Exception, unhandled)
