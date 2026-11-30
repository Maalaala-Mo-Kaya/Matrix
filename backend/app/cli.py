"""Admin tooling. Run: `uv run python -m app.cli init-admin [--force]`.

Sample data: `seed-sample --from <seed.json> [--sql-out f.sql]`,
`export-snapshot [--term <uuid>] [--out f.json]`.
"""

import argparse
import asyncio
import getpass
import json
import sys
import uuid
from pathlib import Path

from sqlalchemy import select, update

from app.config import settings
from app.core.security import (
    hash_secret,
    normalize_answer,
    password_problem,
    utcnow,
)
from app.database import AsyncSessionLocal, engine
from app.models.auth import AdminAccount, ResetToken, SecurityQuestion, Session
from app.services import snapshot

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
MOCK_SEED = BACKEND_DIR.parent / "frontend" / "mock-server" / "seed.json"
ADMIN_DEFAULTS = BACKEND_DIR / "seed" / "admin_defaults.json"


def _default_credentials() -> tuple[str, list[tuple[str, str]]]:
    """DEV ONLY: the mock login password + its questions, plus the extra default questions."""
    mock = json.loads(MOCK_SEED.read_text(encoding="utf-8"))
    extra = json.loads(ADMIN_DEFAULTS.read_text(encoding="utf-8"))["extra_questions"]
    questions = [(q["text"], q["answer"]) for q in mock["security_questions"]]
    questions += [(q["text"], q["answer"]) for q in extra]
    return mock["admin_account"]["password"], questions[:MAX_QUESTIONS]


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


async def seed_sample(source: Path, sql_out: Path | None, force_append: bool) -> int:
    seeded = snapshot.map_seed(json.loads(source.read_text(encoding="utf-8")))
    stmts = snapshot.build_statements(seeded)
    if sql_out is not None:
        sql_out.write_text(snapshot.render_sql(stmts), encoding="utf-8")
        print(f"Wrote {len(stmts)} statements to {sql_out}. Nothing was executed.")
        return 0
    async with AsyncSessionLocal() as db, db.begin():
        busy = [] if force_append else await snapshot.occupied_tables(db)
        if busy:
            print("Refusing to seed: these tables already have live rows: " + ", ".join(busy))
            print("Use --force-append to insert anyway.")
            return 1
        for stmt in stmts:
            await db.execute(stmt)
    print(f"Seeded the sample data ({len(stmts)} statements).")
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
        help="DEV ONLY: default login + 5 questions (mock seed + seed/admin_defaults.json).",
    )
    seed = sub.add_parser("seed-sample", help="DEV ONLY: load the mock server's school tables.")
    seed.add_argument("--from", dest="source", type=Path, required=True, help="Path to seed.json.")
    seed.add_argument("--sql-out", type=Path, help="Write literal SQL to a file; run nothing.")
    seed.add_argument("--force-append", action="store_true", help="Skip the empty-tables check.")
    snap = sub.add_parser("export-snapshot", help="Write live rows as mock-shaped SchoolData JSON.")
    snap.add_argument("--term", type=uuid.UUID, help="Term for schedule rows (default: workspace).")
    snap.add_argument("--out", type=Path, help="Output file (default: stdout).")
    sys.exit(asyncio.run(_run(parser.parse_args())))


if __name__ == "__main__":
    main()
