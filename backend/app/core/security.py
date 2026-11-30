import hashlib
import re
import secrets
import unicodedata
from datetime import UTC, datetime

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from starlette.concurrency import run_in_threadpool

MAX_PASSWORD_LENGTH = 256
MIN_PASSWORD_LENGTH = 8

_hasher = PasswordHasher()  # argon2id with the library's current defaults
_WHITESPACE = re.compile(r"\s+")


def utcnow() -> datetime:
    return datetime.now(UTC)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def normalize_answer(value: str) -> str:
    """NFKC, collapse whitespace, lowercase: the form that is hashed and compared."""
    return _WHITESPACE.sub(" ", unicodedata.normalize("NFKC", value)).strip().lower()


def password_problem(value: str) -> str | None:
    """Return the message for a password that breaks the rules, or None (mirrors the web app)."""
    if len(value) > MAX_PASSWORD_LENGTH:
        return f"Use at most {MAX_PASSWORD_LENGTH} characters."
    if len(value) < MIN_PASSWORD_LENGTH:
        return f"Use at least {MIN_PASSWORD_LENGTH} characters."
    if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        return "Include at least one letter and one number."
    return None


def _verify(hash_: str, value: str) -> bool:
    try:
        return _hasher.verify(hash_, value)
    except VerificationError, InvalidHashError:
        return False


async def hash_secret(value: str) -> str:
    return await run_in_threadpool(_hasher.hash, value)


async def verify_secret(hash_: str, value: str) -> bool:
    if len(value) > MAX_PASSWORD_LENGTH:
        return False
    return await run_in_threadpool(_verify, hash_, value)
