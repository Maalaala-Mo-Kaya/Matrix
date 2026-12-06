"""Admin tooling. Run: `uv run python -m app.cli init-admin [--username admin] [--force]`.
The hidden SuperAdmin: `init-superadmin` (dev: default password; otherwise it asks).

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

from sqlalchemy import func, select, text, update
from sqlalchemy.schema import Table

from app.config import settings
from app.core.security import (
    hash_secret,
    normalize_answer,
    password_problem,
    utcnow,
)
from app.database import AsyncSessionLocal, engine
from app.models.auth import ResetToken, Role, SecurityQuestion, Session, User
from app.models.base import Base
from app.services.schedule import simulation, snapshot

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


SUPERADMIN_USERNAME = "superadmin"
# Development convenience only: the hidden SuperAdmin has no screen yet. Outside ENV=dev the
# password is asked for instead (see `init-superadmin`).
SUPERADMIN_DEV_PASSWORD = "password123"  # noqa: S105


async def _role_id(db: Any, name: str) -> uuid.UUID:
    found = (
        await db.execute(
            select(Role.id).where(func.lower(Role.name) == name.lower(), Role.archived_at.is_(None))
        )
    ).scalar_one_or_none()
    if found is None:
        raise SystemExit(f'Role "{name}" is missing: apply migration 0003 first.')
    return found


async def _save_user(
    username: str,
    role: str,
    password: str,
    questions: list[tuple[str, str]],
    *,
    force: bool,
    hidden: bool,
    display_name: str,
) -> int:
    async with AsyncSessionLocal() as db, db.begin():
        existing = (
            await db.execute(
                select(User)
                .where(func.lower(User.username) == username.lower(), User.archived_at.is_(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if existing is not None and not force:
            print(f'The user "{username}" already exists. Use --force to replace the password.')
            return 1
        now = utcnow()
        password_hash = await hash_secret(password)

        if existing is None:
            user = User(
                id=uuid.uuid7(),
                username=username,
                display_name=display_name,
                role_id=await _role_id(db, role),
                password_hash=password_hash,
                is_hidden=hidden,
            )
            db.add(user)
            await db.flush()
        else:
            user = existing
            user.password_hash = password_hash
            user.password_changed_at = now
            user.login_failures = 0
            user.login_blocked_until = None
            user.recovery_attempts = 0
            user.recovery_locked_until = None
            if questions:
                await db.execute(
                    update(SecurityQuestion)
                    .where(
                        SecurityQuestion.user_id == user.id, SecurityQuestion.archived_at.is_(None)
                    )
                    .values(archived_at=now)
                )
            await db.execute(
                update(ResetToken)
                .where(
                    ResetToken.user_id == user.id,
                    ResetToken.used_at.is_(None),
                    ResetToken.revoked_at.is_(None),
                )
                .values(revoked_at=now)
            )
            await db.execute(
                update(Session)
                .where(Session.user_id == user.id, Session.revoked_at.is_(None))
                .values(revoked_at=now)
            )
        for position, (text, answer) in enumerate(questions, start=1):
            db.add(
                SecurityQuestion(
                    id=uuid.uuid7(),
                    user_id=user.id,
                    position=position,
                    text=text,
                    answer_hash=await hash_secret(normalize_answer(answer)),
                )
            )
    print(f'User "{username}" ({role}) saved with {len(questions)} security questions.')
    return 0


async def init_admin(username: str, force: bool, defaults: bool = False) -> int:
    if defaults and settings.env != "dev":
        print("--defaults is for development only (ENV=dev).")
        return 1
    if defaults:
        password, questions = _default_credentials()
    else:
        password = _ask_password()
        questions = _ask_questions()
    code = await _save_user(
        username,
        "Admin",
        password,
        questions,
        force=force,
        hidden=False,
        display_name="Administrator",
    )
    if code == 0 and defaults:
        print("Default credentials are in use: change the password and questions after login.")
    return code


async def init_superadmin(force: bool) -> int:
    """The hidden SuperAdmin (role SuperAdmin, listed on no screen)."""
    if settings.env == "dev":
        password = SUPERADMIN_DEV_PASSWORD
        print("ENV=dev: the SuperAdmin gets the development default password.")
    else:
        password = _ask_password()
    return await _save_user(
        SUPERADMIN_USERNAME,
        "SuperAdmin",
        password,
        [],
        force=force,
        hidden=True,
        display_name="Super Administrator",
    )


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
            print(
                "Use --force-append to insert anyway "
                "(or python -m app.cli reset-data --yes for a clean slate)."
            )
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


# Rows reset-data never touches: schema bookkeeping, the logins and roles, and migration-0002 data.
KEEP_TABLES = frozenset(
    {
        "alembic_version",
        "users",
        "roles",
        "permissions",
        "role_permissions",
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


async def seed_dev(args: argparse.Namespace) -> int:
    """DEV ONLY: idempotently seed dev admin, superadmin, and sample campus data."""
    if settings.env != "dev":
        print("seed is for development only (ENV=dev).")
        return 1
    if args.reset:
        code = await reset_data(yes=True, dry_run=False)
        if code != 0:
            return code

    async with AsyncSessionLocal() as db:
        admins = (
            await db.execute(
                select(func.count())
                .select_from(User)
                .where(User.is_hidden.is_(False), User.archived_at.is_(None))
            )
        ).scalar_one()
        supers = (
            await db.execute(
                select(func.count())
                .select_from(User)
                .where(User.is_hidden.is_(True), User.archived_at.is_(None))
            )
        ).scalar_one()
        busy = await snapshot.occupied_tables(db)

    if admins == 0:
        if DEV_ADMIN.exists():
            code = await init_admin("admin", force=False, defaults=True)
            if code != 0:
                return code
        else:
            print("No admin user found and seed/dev_admin.local.json is missing; run init-admin.")
    else:
        print("Admin user exists: skipped.")

    if supers == 0:
        code = await init_superadmin(force=False)
        if code != 0:
            return code
    else:
        print("SuperAdmin user exists: skipped.")

    if busy:
        print("Campus tables already populated (" + ", ".join(busy) + "); pass --reset to re-seed.")
        return 0

    rooms, faculty, students = (60, 120, 3200) if args.large else (16, 24, 480)
    data = simulation.generate(rooms, faculty, students, args.seed)
    snapshot.map_seed(data)
    label = f"dev campus ({rooms} rooms, {faculty} faculty, {students} students)"
    return await _insert_seed(data, None, False, label)


async def _run(args: argparse.Namespace) -> int:
    try:
        if args.command == "init-admin":
            return await init_admin(args.username, args.force, args.defaults)
        if args.command == "init-superadmin":
            return await init_superadmin(args.force)
        if args.command == "seed":
            return await seed_dev(args)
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
    init = sub.add_parser("init-admin", help="Create an Admin user (hashes only are stored).")
    init.add_argument("--username", default="admin", help="Login name (default: admin).")
    init.add_argument("--force", action="store_true", help="Replace the password of the user.")
    init.add_argument(
        "--defaults",
        action="store_true",
        help="DEV ONLY: default login + 5 questions (seed/dev_admin.local.json).",
    )
    supa = sub.add_parser("init-superadmin", help="Create the hidden SuperAdmin user.")
    supa.add_argument("--force", action="store_true", help="Reset the SuperAdmin password.")
    dev_seed = sub.add_parser("seed", help="DEV ONLY: seed dev admin and sample campus.")
    dev_seed.add_argument("--reset", action="store_true", help="Truncate school tables first.")
    dev_seed.add_argument(
        "--large",
        action="store_true",
        help="Seed large campus (60 rooms, 120 faculty, 3200 students).",
    )
    dev_seed.add_argument("--seed", type=int, default=2026, help="RNG seed (default: 2026).")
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
