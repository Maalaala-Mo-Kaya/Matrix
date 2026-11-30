"""Admin tooling. Run: `uv run python -m app.cli init-admin [--force]`.

Sample data: `seed-sample --from <seed.json> [--sql-out f.sql]`,
`export-snapshot [--term <uuid>] [--out f.json]`.
DEV ONLY: `simulate [--load]` (large generated campus), `reset-data --yes` (hard reset).
"""

import argparse
import asyncio
import getpass
import json
import sys
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import select, text, update
from sqlalchemy.schema import Table

from app.config import settings
from app.core.security import (
    hash_secret,
    normalize_answer,
    password_problem,
    utcnow,
)
from app.database import AsyncSessionLocal, engine
from app.models.auth import AdminAccount, ResetToken, SecurityQuestion, Session
from app.models.base import Base
from app.services import simulation, snapshot

MAX_QUESTIONS = 5


def _ask_password() -> str:
    while True:
        first = getpass.getpass("New admin password: ")
        problem = password_problem(first)
        if problem:
            print(problem)
            continue
        if getpass.getpass("Repeat the password: ") != first:
            print("Passwords do not match.")
            continue
        return first


def _ask_questions() -> list[tuple[str, str]]:
    print(f"Add 1 to {MAX_QUESTIONS} security questions. Leave the question empty to finish.")
    items: list[tuple[str, str]] = []
    while len(items) < MAX_QUESTIONS:
        text = input(f"Question {len(items) + 1}: ").strip()
        if not text:
            if items:
                break
            print("At least one question is required.")
            continue
        answer = getpass.getpass("Answer (hidden): ")
        if not normalize_answer(answer):
            print("The answer cannot be empty.")
            continue
        items.append((text, answer))
    return items


BACKEND_DIR = Path(__file__).resolve().parents[1]
DEV_ADMIN = BACKEND_DIR / "seed" / "dev_admin.local.json"
ADMIN_DEFAULTS = BACKEND_DIR / "seed" / "admin_defaults.json"


def _default_credentials() -> tuple[str, list[tuple[str, str]]]:
    """DEV ONLY: the dev login password + questions (gitignored file), plus the extra defaults."""
    if not DEV_ADMIN.exists():
        raise SystemExit(
            "seed/dev_admin.local.json is missing: "
            "copy backend/seed/dev_admin.local.json.sample and fill it in."
        )
    dev = json.loads(DEV_ADMIN.read_text(encoding="utf-8"))
    extra = json.loads(ADMIN_DEFAULTS.read_text(encoding="utf-8"))["extra_questions"]
    questions = [(q["text"], q["answer"]) for q in dev["security_questions"]]
    questions += [(q["text"], q["answer"]) for q in extra]
    return dev["password"], questions[:MAX_QUESTIONS]


async def init_admin(force: bool, defaults: bool = False) -> int:
    if defaults and settings.env != "dev":
        print("--defaults is for development only (ENV=dev).")
        return 1
    async with AsyncSessionLocal() as db, db.begin():
        existing = (
            await db.execute(select(AdminAccount).where(AdminAccount.id == 1).with_for_update())
        ).scalar_one_or_none()
        if existing is not None and not force:
            print("An admin account already exists. Use --force to replace it.")
            return 1

        if defaults:
            password, questions = _default_credentials()
        else:
            password = _ask_password()
            questions = _ask_questions()
        now = utcnow()
        password_hash = await hash_secret(password)

        if existing is None:
            db.add(AdminAccount(id=1, password_hash=password_hash))
        else:
            existing.password_hash = password_hash
            existing.password_changed_at = now
            existing.login_failures = 0
            existing.login_blocked_until = None
            existing.recovery_attempts = 0
            existing.recovery_locked_until = None
            await db.execute(
                update(SecurityQuestion)
                .where(SecurityQuestion.archived_at.is_(None))
                .values(archived_at=now)
            )
            await db.execute(
                update(ResetToken)
                .where(ResetToken.used_at.is_(None), ResetToken.revoked_at.is_(None))
                .values(revoked_at=now)
            )
            await db.execute(
                update(Session).where(Session.revoked_at.is_(None)).values(revoked_at=now)
            )
        for position, (text, answer) in enumerate(questions, start=1):
            db.add(
                SecurityQuestion(
                    id=uuid.uuid7(),
                    position=position,
                    text=text,
                    answer_hash=await hash_secret(normalize_answer(answer)),
                )
            )
    print(f"Admin account saved with {len(questions)} security questions.")
    if defaults:
        print("Default credentials are in use: change the password and questions after login.")
    return 0


async def _insert_seed(
    seed: dict[str, Any], sql_out: Path | None, force_append: bool, label: str
) -> int:
    seeded = snapshot.map_seed(seed)
    stmts = snapshot.build_statements(seeded)
    if sql_out is not None:
        sql_out.write_text(snapshot.render_sql(stmts), encoding="utf-8")
        print(f"Wrote {len(stmts)} statements to {sql_out}. Nothing was executed.")
        return 0
    async with AsyncSessionLocal() as db, db.begin():
        busy = [] if force_append else await snapshot.occupied_tables(db)
        if busy:
            print("Refusing to seed: these tables already have live rows: " + ", ".join(busy))
            print("Use --force-append to insert anyway (or sim_reset.bat for a clean slate).")
            return 1
        for stmt in stmts:
            await db.execute(stmt)
    print(f"Loaded {label} ({len(stmts)} statements).")
    return 0


async def seed_sample(source: Path, sql_out: Path | None, force_append: bool) -> int:
    seed = json.loads(source.read_text(encoding="utf-8"))
    return await _insert_seed(seed, sql_out, force_append, "the sample data")


async def simulate(args: argparse.Namespace) -> int:
    """DEV ONLY: generate a large fictional campus; optionally write it out and/or load it."""
    if args.load and settings.env != "dev":
        print("simulate --load is for development only (ENV=dev).")
        return 1
    data = simulation.generate(args.rooms, args.faculty, args.students, args.seed)
    snapshot.map_seed(data)  # fail early if the generated shape is not accepted
    print(f"Simulated campus (seed {args.seed}):")
    print("\n".join(simulation.counts(data)))
    print("Capacity (current term, one class per block):")
    print("\n".join(simulation.capacity(data)))
    if args.json_out is not None:
        args.json_out.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
        print(f"SchoolData JSON written to {args.json_out}.")
    if args.sql_out is not None:
        await _insert_seed(data, args.sql_out, False, "")
    if args.load:
        return await _insert_seed(data, None, args.force_append, "the simulated campus")
    return 0


# Rows reset-data never touches: schema bookkeeping, the admin login, and migration-0002 data.
KEEP_TABLES = frozenset(
    {
        "alembic_version",
        "admin_account",
        "security_questions",
        "programs",
        "semester_types",
        "unit_rules",
    }
)


def reset_tables() -> list[Table]:
    """Every model table except the keep-list (so new tables are covered automatically)."""
    return [t for t in Base.metadata.sorted_tables if t.name not in KEEP_TABLES]


def reset_sql(tables: list[Table]) -> str:
    names = ", ".join(f'"{t.name}"' for t in tables)
    return f"TRUNCATE TABLE {names} RESTART IDENTITY CASCADE;"


async def reset_data(yes: bool, dry_run: bool) -> int:
    """DEV ONLY clean reset: keeps schema, admin login and reference data, empties the rest.

    This is a hard delete, allowed only in development (project rule: production never
    deletes, it archives with archived_at).
    """
    tables = reset_tables()
    gone = {t.name for t in tables}
    for table in Base.metadata.sorted_tables:
        if table.name in KEEP_TABLES:
            for fk in table.foreign_keys:
                if fk.column.table.name in gone:
                    print(f"Refusing: kept table {table.name} references {fk.column.table.name}.")
                    return 1
    sql = reset_sql(tables)
    print(f"Tables to empty ({len(tables)}):")
    for t in tables:
        print(f"  {t.name}")
    print("Kept: " + ", ".join(sorted(KEEP_TABLES)))
    print(sql)
    if dry_run:
        print("Dry run: nothing was executed.")
        return 0
    if settings.env != "dev":
        print("reset-data is for development only (ENV=dev).")
        return 1
    if not yes:
        print("Add --yes to run it.")
        return 1
    async with engine.begin() as conn:
        await conn.execute(text(sql))
    print("Done. Run init-admin --defaults only if the admin login is missing.")
    return 0


async def export_snapshot(term: uuid.UUID | None, out: Path | None) -> int:
    async with AsyncSessionLocal() as db:
        term_id = term or await snapshot.workspace_term(db)
        tables = await snapshot.load_tables(db, term_id)
    text = json.dumps(snapshot.build_snapshot(tables, term_id), indent=2, ensure_ascii=False)
    if out is None:
        print(text)
    else:
        out.write_text(text + "\n", encoding="utf-8")
        print(f"Snapshot written to {out}.")
    return 0


async def _run(args: argparse.Namespace) -> int:
    try:
        if args.command == "init-admin":
            return await init_admin(args.force, args.defaults)
        if args.command == "seed-sample":
            return await seed_sample(args.source, args.sql_out, args.force_append)
        if args.command == "simulate":
            return await simulate(args)
        if args.command == "reset-data":
            return await reset_data(args.yes, args.dry_run)
        if args.command == "export-snapshot":
            return await export_snapshot(args.term, args.out)
        return 2
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    init = sub.add_parser("init-admin", help="Create the admin account (hashes only are stored).")
    init.add_argument("--force", action="store_true", help="Replace an existing admin account.")
    init.add_argument(
        "--defaults",
        action="store_true",
        help="DEV ONLY: default login + 5 questions (seed/dev_admin.local.json, admin_defaults.json).",
    )
    seed = sub.add_parser("seed-sample", help="DEV ONLY: load school tables from a JSON file.")
    seed.add_argument("--from", dest="source", type=Path, required=True, help="SchoolData JSON.")
    seed.add_argument("--sql-out", type=Path, help="Write literal SQL to a file; run nothing.")
    seed.add_argument("--force-append", action="store_true", help="Skip the empty-tables check.")
    sim = sub.add_parser("simulate", help="DEV ONLY: generate/load a large fictional campus.")
    sim.add_argument("--rooms", type=int, default=60)
    sim.add_argument("--faculty", type=int, default=120)
    sim.add_argument("--students", type=int, default=3200)
    sim.add_argument("--seed", type=int, default=2026, help="RNG seed (same seed, same data).")
    sim.add_argument("--json-out", type=Path, help="Write the generated SchoolData JSON.")
    sim.add_argument("--sql-out", type=Path, help="Write literal SQL to a file; run nothing.")
    sim.add_argument("--load", action="store_true", help="Insert into DATABASE_URL (ENV=dev).")
    sim.add_argument("--force-append", action="store_true", help="With --load: skip empty check.")
    reset = sub.add_parser("reset-data", help="DEV ONLY: empty all school data, keep admin + ref.")
    reset.add_argument("--yes", action="store_true", help="Required to actually run it.")
    reset.add_argument("--dry-run", action="store_true", help="Print the table list and SQL only.")
    snap = sub.add_parser("export-snapshot", help="Write live rows as SchoolData JSON.")
    snap.add_argument("--term", type=uuid.UUID, help="Term for schedule rows (default: workspace).")
    snap.add_argument("--out", type=Path, help="Output file (default: stdout).")
    sys.exit(asyncio.run(_run(parser.parse_args())))


if __name__ == "__main__":
    main()
