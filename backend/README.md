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

The easiest route is `setup.bat` in the repository root: it creates the `matrix` database, applies the schema, installs dependencies, creates the `.env` files and the app admin account (see [SETUP.md](../SETUP.md)). The backend connects as the PostgreSQL superuser `postgres`. To do only the backend part by hand:

```powershell
cd backend
uv python install 3.14
uv sync --locked
if (!(Test-Path .env)) { Copy-Item .env.sample .env }
```

## Environment

Settings live in `backend/.env` (see `.env.sample`). `DATABASE_URL` is required (`postgresql+asyncpg://postgres@127.0.0.1:5432/matrix`) and holds no password: asyncpg reads it from your `pgpass.conf` / `PGPASSFILE`. Other keys: `ALLOWED_ORIGINS` (JSON list, used by the Origin check), `COOKIE_SECURE`, `SESSION_TTL_HOURS`, `ENV` (`dev` or `prod`; a request without an Origin header is only accepted in dev).

## Run

From the repository root, `run.bat` starts everything:

```cmd
run.bat
```

It checks that PostgreSQL answers on `127.0.0.1:5432`, checks that the database is at the Alembic head (it never applies migrations; if one is pending, review and apply `backend\sql\*.sql` by hand), then starts the backend on `http://127.0.0.1:8002` and the frontend on `http://127.0.0.1:5173` together in one window, with a banner showing both addresses. Ctrl+C stops both.

The frontend reaches the backend through `API_URL`. Copy `frontend/.env.sample` to `frontend/.env` (it sets `API_URL=http://127.0.0.1:8002`). Vite proxies `/api` to it.

To run only the backend:

```cmd
cd backend
uv run fastapi dev main.py --port 8002 --host 127.0.0.1
```

`GET /api/health` (and `GET /up`) returns `{"status": "ok", "db": "connected"}`, or `"db": "down"` when PostgreSQL cannot be reached.

Every error is a flat envelope `{ok: false, message, field?, code?}`; every response carries `X-Request-ID`.

## Quality gates

```cmd
uv run ruff check .
uv run ruff format --check .
uv run pyright
```

## Simulation data (development only)

`uv run python -m app.cli simulate` generates a large, reproducible, fictional campus (about 12 courses, 90 blocks, 60 rooms, 300 subjects, 120 faculty) in the `SchoolData` shape and loads it through the same mapper as `seed-sample`. Options: `--rooms`, `--faculty`, `--students`, `--seed`, `--json-out f.json`, `--sql-out f.sql` (no database), `--load` (needs `ENV=dev` and empty school tables; `--force-append` skips that check). It prints the counts and a capacity summary (class-hours against room-hours and teacher-hours).

`uv run python -m app.cli reset-data --dry-run` lists the tables and SQL; `reset-data --yes` truncates every table except `alembic_version`, `users`, `roles`, `permissions`, `role_permissions`, `security_questions`, `programs`, `semester_types`, `unit_rules`. It is a hard delete, allowed only with `ENV=dev`. Windows wrappers: `scripts\sim_inject.bat` and `scripts\sim_reset.bat`.

## Migrations

Migrations live in `app/migrations/versions/`. They are applied **only after the SQL has been reviewed and approved**. Generate the SQL offline (no database connection):

```cmd
uv run alembic upgrade base:0001 --sql > sql/B0_0001_baseline.sql
uv run alembic upgrade 0001:0002 --sql > sql/B0_0002_reference_seed.sql
uv run alembic downgrade head:base --sql > sql/B0_downgrade.sql
```

Review the files in `sql/`. Only after approval run `uv run alembic upgrade head`. The app never deletes rows: it sets `archived_at` instead. Downgrades are for development only.

## Dev admin credentials

`init-admin --defaults` (dev only) reads the password and security questions from `backend/seed/dev_admin.local.json`, which is gitignored. Copy `backend/seed/dev_admin.local.json.sample` to that name and fill it in.
