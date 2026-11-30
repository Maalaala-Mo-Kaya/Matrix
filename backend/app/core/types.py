import re
from datetime import time
from typing import Annotated, Any

from pydantic import BeforeValidator, PlainSerializer

_HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def _parse_hhmm(value: Any) -> Any:
    if isinstance(value, str):
        if not _HHMM.match(value):
            raise ValueError("must be a time as HH:MM")
        return time(int(value[:2]), int(value[3:]))
    return value


def _normalize_text(value: Any) -> Any:
    """Trim and collapse inner whitespace (the app stores normalized text)."""
    return " ".join(value.split()) if isinstance(value, str) else value


HHMM = Annotated[
    time,
    BeforeValidator(_parse_hhmm),
    PlainSerializer(lambda t: t.strftime("%H:%M"), return_type=str),
]
Text = Annotated[str, BeforeValidator(_normalize_text)]
