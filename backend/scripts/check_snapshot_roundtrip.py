"""Offline check (no database): seed.json -> mapped rows -> SchoolData, compared with the seed.

Run: uv run python scripts/check_snapshot_roundtrip.py ../frontend/mock-server/seed.json
"""

import json
import sys
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services import snapshot  # noqa: E402

Row = dict[str, Any]
AUTH_KEYS = {"admin_account", "security_questions", "recovery_state", "sessions", "reset_tokens"}


def _ref_row(table: str, src: Row, new_id: uuid.UUID) -> Row:
    fields = (
        ("name", "code", "sort_order", "is_active", "aliases")
        if table == "semester_types"
        else ("name", "min_year", "max_year")
    )
    return {k: src[k] for k in fields} | {"id": new_id}


def _signature(value: Any) -> str:
    if isinstance(value, bool):
        return "bool"
    if isinstance(value, int | float):
        return "number"
    return type(value).__name__


def _compare(table: str, left: list[Row], right: list[Row], problems: list[str]) -> None:
    if len(left) != len(right):
        problems.append(f"{table}: {len(left)} seed rows vs {len(right)} exported")
    for i, (a, b) in enumerate(zip(left, right, strict=False)):
        if set(a) != set(b):
            only_seed, only_out = set(a) - set(b), set(b) - set(a)
            problems.append(
                f"{table}[{i}]: keys differ, seed-only {only_seed}, out-only {only_out}"
            )
            continue
        for key in a:
            if a[key] is None or b[key] is None:
                continue
            if _signature(a[key]) != _signature(b[key]):
                problems.append(f"{table}[{i}].{key}: {_signature(a[key])} vs {_signature(b[key])}")


def main(path: Path) -> int:
    seed: Row = json.loads(path.read_text(encoding="utf-8"))
    ref_rows: dict[str, list[Row]] = {"semester_types": [], "programs": []}

    def resolve(table: str, src: Row) -> uuid.UUID:
        new_id = uuid.uuid7()
        ref_rows[table].append(_ref_row(table, src, new_id))
        return new_id

    seeded = snapshot.map_seed(seed, resolve)
    tables: dict[str, list[Row]] = {**ref_rows, "unit_rules": seeded.unit_rules}
    for key, rows in seeded.rows.items():
        tables[snapshot.INSERT_MODELS[key].__tablename__] = rows
    for spec in snapshot.SPECS:
        tables.setdefault(spec.table, [])
    out = snapshot.build_snapshot(tables, seeded.workspace_term_id)

    problems: list[str] = []
    for key, value in seed.items():
        if key in AUTH_KEYS or key.startswith("_"):
            continue
        if key not in out:
            problems.append(f"{key}: missing from export")
        elif isinstance(value, list):
            _compare(key, value, out[key], problems)
        elif key == "workspace" and set(value) != set(out[key]):
            problems.append("workspace: keys differ")
        elif key == "schema_version" and value != out[key]:
            problems.append(f"schema_version: {value!r} vs {out[key]!r}")
    extra = set(out) - set(seed)
    if extra:
        problems.append(f"export-only top-level keys: {sorted(extra)}")

    # Every id reference must point at an exported row.
    known = {r["id"] for rows in out.values() if isinstance(rows, list) for r in rows if "id" in r}
    for key, rows in out.items():
        if not isinstance(rows, list):
            continue
        for row in rows:
            for name, value in row.items():
                if name.endswith("_id") and isinstance(value, str) and value not in known:
                    problems.append(f"{key}.{name}: {value} is not an exported id")
    for faculty in out["faculties"]:
        refs = faculty["subject_ids"] + [x for x in faculty["levels_taught"] if x != "all"]
        problems += [f"faculties {faculty['id']}: dangling {r}" for r in refs if r not in known]

    # Tables without id content must round-trip value for value.
    for key in ("time_shifts", "unit_rules", "employment_types", "faculties", "subjects"):
        drop = {"id", "levels_taught", "department_id", "employment_type_id"} | {
            n for n in seed[key][0] if n.endswith("_id") or n.endswith("_ids")
        }
        a = [{k: v for k, v in r.items() if k not in drop} for r in seed[key]]
        b = [{k: v for k, v in r.items() if k not in drop} for r in out[key]]
        if a != b:
            problems.append(f"{key}: values differ")
    if not all(isinstance(r["hours_per_unit"], Decimal) for r in seeded.unit_rules):
        problems.append("unit_rules: hours not Decimal")

    # SQL rendering sanity (compile only, no connection).
    sql = snapshot.render_sql(snapshot.build_statements(seeded))
    print(f"rendered {len(sql.splitlines()) - 2} statements; first insert:")
    print(next(line for line in sql.splitlines() if line.startswith("INSERT"))[:200])

    for table in sorted(k for k in seed if isinstance(seed[k], list) and k not in AUTH_KEYS):
        print(f"{table:28} seed={len(seed[table]):3} out={len(out[table]):3}")
    print("PROBLEMS:" if problems else "OK: key sets, types and counts match")
    for p in problems:
        print(" -", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
