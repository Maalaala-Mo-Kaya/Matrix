"""DEV ONLY parity tool: run the TypeScript and Python schedule engines on one SchoolData file.

    uv run python tools/parity/compare.py <school.json>

Runs three scenarios on the file's workspace term and diffs the two engines on natural keys
(names and codes, not generated ids):

  1. generate    the whole term, automated slots cleared (what Generate does)
  2. tesda-only  `only_block_ids` = the TESDA blocks, on an empty term
  3. locked      three slots from run 1 pre-inserted as manual overrides, then generate again
  4. tesda-late  regular classes first, then TESDA Placement on top (exercises room borrowing)

Exits non-zero on any difference. This is a development check, not a test suite.
"""

import json
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path
from typing import Any, cast

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from app.engine.engine import run_engine  # noqa: E402
from app.engine.rules import is_tesda_course  # noqa: E402
from app.engine.types import SchoolData  # noqa: E402
from app.engine.validator import validate_schedule  # noqa: E402

TS_RUNNER = Path(__file__).with_name("run_ts_engine.mjs")
FIXED_NOW = "2026-01-01T00:00:00.000Z"

type Json = dict[str, Any]


def run_ts(db: Json, only_blocks: list[str] | None = None) -> Json:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as fh:
        json.dump(db, fh)
        path = fh.name
    cmd = ["node", str(TS_RUNNER), path]
    if only_blocks is not None:
        cmd += ["--only-blocks", ",".join(only_blocks)]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, check=True)
    except subprocess.CalledProcessError as exc:
        print(exc.stderr)
        raise
    finally:
        Path(path).unlink(missing_ok=True)
    return json.loads(out.stdout)


def run_py(db: Json, term_id: str, only_blocks: list[str] | None = None) -> Json:
    data = cast(SchoolData, json.loads(json.dumps(db)))  # the engine must not touch the input
    term = next(t for t in data["academic_terms"] if t["id"] == term_id)
    counter = iter(range(1, 10**9))
    result = run_engine(
        data,
        term,
        lambda: str(next(counter)),
        FIXED_NOW,
        only_block_ids=set(only_blocks) if only_blocks is not None else None,
    )
    after = dict(db)
    after["schedule_entries"] = [
        *[s for s in db["schedule_entries"] if s["term_id"] != term_id],
        *result["entries"],
    ]
    after["schedule_exceptions"] = result["exceptions"]
    violations = validate_schedule(cast(SchoolData, after), term_id)
    return {
        "term_id": term_id,
        "entries": result["entries"],
        "exceptions": result["exceptions"],
        "placed_items": result["placed_items"],
        "moved_slots": result["moved_slots"],
        "violations": violations,
    }


def names(db: Json) -> dict[str, dict[str, str]]:
    return {
        "block": {b["id"]: b["name"] for b in db["blocks"]},
        "subject": {s["id"]: s["code"] for s in db["subjects"]},
        "room": {r["id"]: r["name"] for r in db["rooms"]},
        "faculty": {f["id"]: f["name"] for f in db["faculties"]},
    }


def entry_keys(db: Json, entries: list[Json]) -> list[tuple[Any, ...]]:
    n = names(db)
    return [
        (
            n["block"].get(e["block_id"]),
            n["subject"].get(e["subject_id"]),
            e["session_type"],
            e["day"],
            e["start_time"],
            e["end_time"],
            n["room"].get(e["room_id"]),
            n["faculty"].get(e["faculty_id"]),
            e["is_borrowed"],
            n["room"].get(e["standby_room_id"]),
            e["merged_group_id"] is not None,
        )
        for e in entries
    ]


def exception_keys(db: Json, exceptions: list[Json]) -> list[tuple[Any, ...]]:
    n = names(db)
    return [
        (
            e["reason"],
            n["block"].get(e["block_id"]),
            n["subject"].get(e["subject_id"]),
            e.get("session_type"),
        )
        for e in exceptions
    ]


def diff(label: str, a: list[tuple[Any, ...]], b: list[tuple[Any, ...]]) -> int:
    ca, cb = Counter(a), Counter(b)
    only_ts, only_py = ca - cb, cb - ca
    for key, n in only_ts.items():
        print(f"  {label} only in TS  x{n}: {key}")
    for key, n in only_py.items():
        print(f"  {label} only in PY  x{n}: {key}")
    if not only_ts and not only_py and a != b:
        print(f"  note: {label} same set, different order")
    return sum(only_ts.values()) + sum(only_py.values())


def compare(title: str, db: Json, only_blocks: list[str] | None = None) -> tuple[int, Json]:
    ts = run_ts(db, only_blocks)
    py = run_py(db, ts["term_id"], only_blocks)
    bad = 0
    bad += diff("entry", entry_keys(db, ts["entries"]), entry_keys(db, py["entries"]))
    bad += diff(
        "exception", exception_keys(db, ts["exceptions"]), exception_keys(db, py["exceptions"])
    )
    for field in ("placed_items", "moved_slots"):
        if ts[field] != py[field]:
            print(f"  {field}: TS {ts[field]} vs PY {py[field]}")
            bad += 1
    # The Python validator on the TypeScript output must agree with the TypeScript validator.
    after_ts = dict(db)
    after_ts["schedule_entries"] = [
        *[s for s in db["schedule_entries"] if s["term_id"] != ts["term_id"]],
        *ts["entries"],
    ]
    py_on_ts = validate_schedule(cast(SchoolData, after_ts), ts["term_id"])
    for name, got in (
        ("PY validator on PY output", py["violations"]),
        ("PY validator on TS output", py_on_ts),
    ):
        if got != ts["violations"]:
            print(f"  violations differ: TS {ts['violations']} vs {name} {got}")
            bad += 1
    reasons = Counter(e["reason"] for e in ts["exceptions"])
    print(
        f"{'OK  ' if bad == 0 else 'FAIL'} {title}: TS {len(ts['entries'])} slots / "
        f"{len(ts['exceptions'])} exceptions {dict(reasons)} / {len(ts['violations'])} violations; "
        f"PY {len(py['entries'])} slots / {len(py['exceptions'])} exceptions / "
        f"{len(py['violations'])} violations; placed {ts['placed_items']}/{py['placed_items']}, "
        f"moved {ts['moved_slots']}/{py['moved_slots']}; {bad} differences"
    )
    return bad, ts


def with_entries(db: Json, term_id: str, entries: list[Json]) -> Json:
    out = dict(db)
    out["schedule_entries"] = [
        *[s for s in db["schedule_entries"] if s["term_id"] != term_id],
        *entries,
    ]
    return out


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    db: Json = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    typed = cast(SchoolData, db)
    total = 0

    bad, first = compare("generate", db)
    total += bad
    term_id = first["term_id"]

    tesda_blocks = [b["id"] for b in db["blocks"] if is_tesda_course(typed, b["course_id"])]
    print(f"TESDA blocks: {tesda_blocks}")

    bad, _ = compare("tesda-only", db, tesda_blocks)
    total += bad

    locked = [dict(e, is_manual_override=True) for e in first["entries"][:3]]
    bad, _ = compare("locked", with_entries(db, term_id, locked))
    total += bad

    regular = [e for e in first["entries"] if e["block_id"] not in set(tesda_blocks)]
    bad, _ = compare("tesda-late", with_entries(db, term_id, regular), tesda_blocks)
    total += bad

    print("PARITY OK" if total == 0 else f"PARITY FAILED: {total} differences")
    return 0 if total == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
