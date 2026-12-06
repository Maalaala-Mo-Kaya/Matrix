# Matrix backend

![Python](https://img.shields.io/badge/Python-243447?logo=python&logoColor=white)
![uv](https://img.shields.io/badge/uv-243447?logo=uv&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-243447?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-243447?logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-243447?logo=sqlalchemy&logoColor=white)
![asyncpg](https://img.shields.io/badge/asyncpg-243447?logo=postgresql&logoColor=white)
![Alembic](https://img.shields.io/badge/Alembic-243447?logo=python&logoColor=white)
![Pydantic Settings](https://img.shields.io/badge/Pydantic%20Settings-243447?logo=pydantic&logoColor=white)

The Matrix API uses FastAPI and connects to PostgreSQL through SQLAlchemy and asyncpg.

## Local setup

Install uv and have PostgreSQL 18 or newer running (the schema uses `uuidv7()`). The project pins Python 3.14.

The easiest route is `run.bat --setup` in the repository root: it prompts once for your PostgreSQL password, creates the database, applies the schema, installs dependencies, creates the `.env` files, and creates the app admin account (see [SETUP.md](../SETUP.md)). To do only the backend part by hand:

```powershell
cd backend
uv python install 3.14
uv sync --locked
if (!(Test-Path .env)) { Copy-Item .env.sample .env }
```

## Environment

Settings live in `backend/.env` (see `.env.sample`). `DATABASE_URL` is required (`postgresql+asyncpg://<user>:<password>@<host>:<port>/<database>`). Other keys: `ALLOWED_ORIGINS` (JSON list, used by the Origin check), `COOKIE_SECURE`, `SESSION_TTL_HOURS`, `ENV` (`dev` or `prod`; a request without an Origin header is only accepted in dev).

## Run

From the repository root, `run.bat` starts everything:

```cmd
run.bat
```

It checks that PostgreSQL answers on the host/port in `DATABASE_URL`, checks that the database is at the Alembic head (run `run.bat --migrate` if a migration is pending), then starts the backend and frontend together in one window using the ports configured in `frontend/.env` (`API_URL` and `PORT`, defaulting to `8000` and `5173`). `Ctrl+C` stops both.

To run only the backend:

```cmd
cd backend
uv run fastapi dev main.py --port 8000 --host 127.0.0.1
```

`GET /api/health` (and `GET /up`) returns `{"status": "ok", "db": "connected"}`, or `"db": "down"` when PostgreSQL cannot be reached.

Every error is a flat envelope `{ok: false, message, field?, code?}`; every response carries `X-Request-ID`.

## Quality gates

```cmd
uv run ruff check .
uv run ruff format --check .
uv run pyright
```

## Seeding & simulation data (development only)

From the repository root, `run.bat --seed` idempotently ensures the dev `admin`/`superadmin` accounts exist and seeds a sample campus (`--reset` truncates school tables first; `--large` seeds a full 60-room / 120-faculty / 3200-student campus).

For finer control from `backend/`:

- `uv run python -m app.cli seed [--reset] [--large] [--seed 2026]`
- `uv run python -m app.cli simulate` generates a fictional campus (`--rooms`, `--faculty`, `--students`, `--seed`, `--json-out`, `--sql-out`, `--load`, `--force-append`).
- `uv run python -m app.cli reset-data --dry-run` / `reset-data --yes` truncates school tables while keeping `alembic_version`, `users`, `roles`, `permissions`, `role_permissions`, `security_questions`, `programs`, `semester_types`, and `unit_rules`.

## Migrations

Migrations live in `app/migrations/versions/`. Generate SQL offline (no database connection) to review before applying:

```cmd
uv run alembic upgrade base:0001 --sql > sql/B0_0001_baseline.sql
uv run alembic upgrade 0001:0002 --sql > sql/B0_0002_reference_seed.sql
uv run alembic downgrade head:base --sql > sql/B0_downgrade.sql
```

Apply pending migrations with `run.bat --migrate` (or `uv run alembic upgrade head` inside `backend/`). The app never deletes business rows: it sets `archived_at` instead. Downgrades are for development only.

## Dev admin credentials

`init-admin --defaults` (and `seed`, dev only) reads the password and security questions from `backend/seed/dev_admin.local.json`, which is gitignored. Copy `backend/seed/dev_admin.local.json.sample` to that name and fill it in.
