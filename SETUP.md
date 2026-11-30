# Sched Matrix — Setup

This guide sets up Sched Matrix on one Windows PC: PostgreSQL, the FastAPI backend (`backend/`) and the React frontend (`frontend/`). The frontend calls the backend through `/api`, and the backend stores everything in PostgreSQL.

To try the UI without a database, skip to [Mock mode](#mock-mode-no-database).

The application uses **one database role, `Admin`** (case-sensitive; written `"Admin"` in SQL). It owns the `matrix` database and the backend connects as it. The `postgres` superuser is used only once, by setup, to create that role and database.

---

## Quick setup

1. Install the prerequisites in section 1 (PostgreSQL 18+, uv, Node.js 24, Git) and make sure the PostgreSQL service is running.
2. Optional: add the superuser to `%USERPROFILE%\.postgres\pgpass.conf` so setup does not ask for its password. Without this line psql prompts for the `postgres` password.

   ```text
   127.0.0.1:5432:*:postgres:<postgres password>
   ```

3. From the repository root run:

   ```powershell
   .\setup.bat
   ```

   It asks you to choose a password for the `Admin` role (stored only in pgpass), then creates the role and database, applies the schema, installs backend and frontend dependencies, creates the `.env` files and asks for the app admin password and security questions. It is safe to re-run: finished steps are skipped and nothing is dropped or overwritten.

   | Switch | Effect |
   | --- | --- |
   | `-DbName <name>` | Database name (default `matrix`). |
   | `-DbUser <name>` | Application role (default `Admin`). |
   | `-SampleData` | Development only: load the sample school data when `courses` is empty. |
   | `-DevAdmin` | Development only: create the app admin with `init-admin --defaults` (needs `ENV=dev`). |

4. Start the app:

   ```powershell
   .\run.bat
   ```

---

## Manual setup

The steps below do the same by hand.

## 1. Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| PostgreSQL | 18 or newer | The schema uses `uuidv7()`. These steps assume the Windows installer (service `postgresql-x64-19`, binaries in `C:\Program Files\PostgreSQL\19\bin`). |
| uv | latest | Python package manager; it installs Python 3.14 for you. |
| Node.js | 24 (with npm) | For the frontend. |
| Git | any | To clone the repository. |

Install uv from PowerShell:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

> **Always use `127.0.0.1`, never `localhost`.** On Windows `localhost` can resolve to `::1` (IPv6), which does not match the pgpass entries and can make connections slow or fail.

---

## 2. Database

### 2.1 Password file (pgpass)

Passwords never go into the repository or `.env` files. PostgreSQL clients and the backend read them from a pgpass file.

1. Create `%USERPROFILE%\.postgres\pgpass.conf` with one line per role (fill in your own passwords; the `postgres` line is optional and only needed for the role and database steps):

   ```text
   127.0.0.1:5432:*:postgres:<postgres password>
   127.0.0.1:5432:*:Admin:<Admin password>
   ```

2. Point `PGPASSFILE` at it for your user (open a new terminal afterwards):

   ```powershell
   setx PGPASSFILE "$env:USERPROFILE\.postgres\pgpass.conf"
   ```

`scripts\psql.bat` and `run.bat` also default to this path.

### 2.2 Role and database

Make sure the PostgreSQL service is running (from an administrator shell: `net start postgresql-x64-19`). Then open psql as the `postgres` superuser:

```powershell
scripts\psql.bat postgres postgres
```

In psql, create the application role and its database. `\password` prompts for the password, so it never appears in your shell history. Use the same password you put in pgpass:

```sql
CREATE ROLE "Admin" LOGIN;
\password Admin
CREATE DATABASE matrix OWNER "Admin";
\q
```

### 2.3 Schema and reference data

Apply the reviewed SQL files from `backend/sql/`, in order, as `Admin` (so `Admin` owns the new tables):

```powershell
scripts\psql.bat Admin matrix -f backend/sql/B0_0001_baseline.sql
```

```powershell
scripts\psql.bat Admin matrix -f backend/sql/B0_0002_reference_seed.sql
```

These files also record the Alembic revision, so `run.bat`'s migration check passes afterwards.

> **Migrations are never applied automatically.** When a new migration arrives, generate its SQL offline, review it, then apply it the same way (see [backend/README.md](backend/README.md#migrations)). `run.bat` refuses to start while a migration is pending.

Optional, **development only**: `backend/sql/B4_sample_seed.sql` loads sample school data (courses, rooms, faculty, curriculum) so you can try Generate straight away. Apply it the same way, and only to a development database.

---

## 3. Backend

```powershell
cd backend
uv python install 3.14
uv sync --locked
Copy-Item .env.sample .env
```

Edit `backend/.env`:

| Key | Value |
| --- | --- |
| `DATABASE_URL` | `postgresql+asyncpg://Admin@127.0.0.1:5432/matrix` (no password: it comes from pgpass) |
| `ALLOWED_ORIGINS` | Browser origins allowed to send changes. The default covers the Vite dev server. |
| `COOKIE_SECURE` | `false` on localhost; `true` behind HTTPS. |
| `SESSION_TTL_HOURS` | Session lifetime, default `12`. |
| `ENV` | `dev` or `prod`. |

### 3.1 Admin account

Sched Matrix has a single admin account. Create it from `backend/`:

```powershell
uv run python -m app.cli init-admin
```

It asks for a password (at least one letter and one number; the length limits are shown if you break them) and for 1 to 5 security questions with hidden answers. Only hashes are stored.

For development only (`ENV=dev`), `init-admin --defaults` creates the default login and 5 default security questions. Change them after the first sign-in. Use `--force` to replace an existing admin account.

---

## 4. Frontend

```powershell
cd frontend
npm ci
Copy-Item .env.sample .env
```

`frontend/.env` contains `API_URL=http://127.0.0.1:8002`, which makes the Vite dev server forward `/api` to the backend.

---

## 5. Run

From the repository root:

```powershell
.\run.bat
```

`run.bat`:

1. checks that PostgreSQL answers on `127.0.0.1:5432`,
2. checks that the database is at the latest migration (it stops if one is pending, and never applies it),
3. opens a **Backend** window: FastAPI on `http://127.0.0.1:8002`,
4. opens a **Frontend** window: Vite, usually on `http://localhost:5173`.

Open the frontend URL and sign in with the admin password.

Check the backend on its own at `http://127.0.0.1:8002/api/health`. It should return `{"status": "ok", "db": "connected"}`.

To start the pieces by hand instead:

```powershell
cd backend; uv run fastapi dev main.py --port 8002 --host 127.0.0.1
```

```powershell
cd frontend; npm run dev
```

---

## Mock mode (no database)

To work on the UI without PostgreSQL or the backend, leave `API_URL` empty in `frontend/.env` (or delete the file) and run `npm run dev` in `frontend/`. Vite then serves `/api` from a JSON file in `frontend/mock-server/`. `npm run mockdb:reset` starts the mock over. See [frontend/README.md](frontend/README.md).

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `role "Admin" does not exist` | The role has not been created yet. Run `setup.bat`. |
| `password authentication failed for user "Admin"` | The pgpass line for `Admin` is missing or has a different password. Run `setup.bat` again (it asks for a new password and updates the line), or fix `pgpass.conf`. |
| `run.bat`: "Run setup.bat first." | `backend\.env`, `frontend\.env`, `frontend\node_modules` or `backend\.venv` is missing. Run `setup.bat`. |
| Slow or failed DB connections | Use `127.0.0.1` everywhere, not `localhost`. |
| `run.bat`: "PostgreSQL is not ready" | Start the service from an administrator shell: `net start postgresql-x64-19`. If PostgreSQL is installed elsewhere, set `PGBIN` to its `bin` folder. |
| `run.bat`: "A migration is pending" | Review and apply the new SQL in `backend\sql\` (section 2.3), then run it again. |
| `run.bat` cannot find uv | Put uv on `PATH`, or install it to `%APPDATA%\Python\Python315\Scripts\uv.exe`. |
| Health shows `"db": "down"` | Check `DATABASE_URL`, that `PGPASSFILE` is set in the shell that started the backend, and that the pgpass line matches host, port, database and user exactly. |
| Sign-in says "Too many attempts" | Login is throttled after repeated failures. Wait the number of seconds shown. |
| Port 8002 already in use | Stop the other process, or start the backend on another port and change `API_URL` to match. |

---

## Data rules

- The app never deletes business data. A "delete" archives the row (`archived_at`) so history is kept.
- Hard deletes, `B0_downgrade.sql` and the sample seed are for development databases only.
