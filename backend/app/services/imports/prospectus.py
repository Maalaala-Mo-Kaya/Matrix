"""Prospectus photo import (flowchart 14): a photo in, staged curriculum rows out.

Nothing is saved here. The rows go to the browser's staging table and then through the
same check and import as a CSV upload.
"""

import re
from dataclasses import asdict
from difflib import SequenceMatcher
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.errors import ApiProblem
from app.ocr import reader
from app.services.imports.bulk import course_of

MAX_BYTES = 15 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg", "image/png"}
_FILLER = {"BACHELOR", "SCIENCE", "MAJOR", "AND"}


def _words(text: str) -> list[str]:
    return [w for w in re.findall(r"[A-Z]+", text.upper()) if len(w) >= 3 and w not in _FILLER]


def course_matches(header_text: str, course_code: str, course_name: str) -> bool | None:
    """Whether the course name read from the photo is the chosen course; None if none was read.

    Word by word with a typo margin, because OCR misspells the large title
    (HOSPTALITY, ARMINISTRATION): most header words must resemble a word of the course.
    """
    words = _words(header_text)
    if not words:
        return None
    known = _words(f"{course_code} {course_name}")
    hits = sum(1 for w in words if any(SequenceMatcher(None, w, k).ratio() >= 0.75 for k in known))
    return hits >= 0.6 * len(words)


async def read_photo(
    db: AsyncSession, course_id: str, data: bytes, content_type: str | None
) -> dict[str, Any]:
    course = await course_of(db, {"course_id": course_id})
    if content_type not in IMAGE_TYPES:
        raise ApiProblem(400, "Choose a JPG or PNG photo of the prospectus.", "file")
    if len(data) > MAX_BYTES:
        raise ApiProblem(413, "The photo is larger than 15 MB. Take or save a smaller one.", "file")
    reason = reader.available()
    if reason:
        raise ApiProblem(503, reason, code="ocr_unavailable")
    result = await run_in_threadpool(reader.read, data)
    if result is None:
        raise ApiProblem(400, "That file could not be opened as a photo.", "file")
    if not result.rows:
        raise ApiProblem(
            422,
            "No course rows were found in the photo. Take it straight on, in good light, "
            "with the whole page in view.",
            "file",
        )
    header = result.header
    return {
        "rows": [asdict(r) for r in result.rows],
        "header": {
            "course_text": header.course_text,
            "effective_year": header.effective_year,
            "course_matches": course_matches(header.course_text, course.code, course.name),
        },
        "seconds": result.seconds,
    }
