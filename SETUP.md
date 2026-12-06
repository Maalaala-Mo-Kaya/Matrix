# Sched Matrix — Setup

This guide sets up Sched Matrix on one Windows PC: PostgreSQL, the FastAPI backend (`backend/`) and the React frontend (`frontend/`). The frontend calls the backend through `/api`, and the backend stores everything in PostgreSQL.

The application connects to PostgreSQL as the superuser **`postgres`** (the account the PostgreSQL installer creates): there is one database user and no separate application role. That is fine on a single local PC. On a shared or production server, use a separate least-privilege role instead.

---

## Quick setup

1. Install the prerequisites in section 1 (PostgreSQL 18+, uv, Node.js 24, Git) and make sure the PostgreSQL service is running.
2. From the repository root run:

   ```powershell
   .\run.bat --setup
   ```

   It prompts once for your PostgreSQL password (kept in memory for setup and written to `backend/.env`), creates the database, applies the schema, installs backend and frontend dependencies, downloads the prospectus photo reader's models (about 36 MB, see section 3.2), creates the `.env` files, and asks for the app admin password and security questions. It is safe to re-run: finished steps are skipped and nothing is dropped or overwritten. If the model download fails (for example offline), setup continues and says to run `uv run python -m app.ocr.reader` in `backend\` later.

   | Switch | Effect |
   | --- | --- |
   | `-DbName <name>` | Database name (default `matrix`). |
   | `-DbHost <host>` | Database host (default `127.0.0.1`). |
   | `-DbPort <port>` | Database port (default `5432`). |
   | `-PgUser <user>` | PostgreSQL user (default `postgres`). |
   | `-BackendPort <port>` | Backend port written to `frontend\.env` (default `8000`). |
   | `-FrontendPort <port>` | Frontend port written to `frontend\.env` and `ALLOWED_ORIGINS` (default `5173`). |
   | `-SampleData` | Development only: load the sample school data when `courses` is empty. |
   | `-DevAdmin` | Development only: create the app admin with `init-admin --defaults` (needs `ENV=dev` and `backend/seed/dev_admin.local.json`, copied from `dev_admin.local.json.sample`). |

3. Start the app:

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
| Internet | first setup | uv, npm and the photo reader's models download packages once. After that the app runs offline. |

Install uv from PowerShell:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

> **Prefer `127.0.0.1` over `localhost` on Windows.** `localhost` can resolve to `::1` (IPv6), which can make local connections slower if PostgreSQL only listens on IPv4.

---

## 2. Database

### 2.1 Database & psql helper

Make sure the PostgreSQL service is running (from an administrator shell: `net start postgresql-x64-18`, or your installed version). Then open psql using [scripts/psql.bat](scripts/psql.bat), which reads host, port, user, and database from `backend/.env`:

```powershell
scripts\psql.bat
```

In psql, create the database (it is owned by `postgres`):

```sql
CREATE DATABASE matrix;
\q
```

### 2.3 Schema and reference data

Apply the reviewed SQL files from `backend/sql/`, in order, as `postgres`:

```powershell
scripts\psql.bat postgres matrix -f backend/sql/B0_0001_baseline.sql
```

```powershell
scripts\psql.bat postgres matrix -f backend/sql/B0_0002_reference_seed.sql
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
| `DATABASE_URL` | `postgresql+asyncpg://<user>:<password>@<host>:<port>/<database>` |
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

### 3.2 Prospectus photo reader (optional)

**Read a photo** on the curriculum bulk upload reads a photo of a printed prospectus into the staging table. It runs inside the backend on the CPU, with no GPU and no internet: RapidOCR (PP-OCRv6 models on ONNX Runtime). A photo takes about 5-10 seconds on a laptop CPU, plus a few seconds to load the models the first time after the backend starts. Photos are read in memory and are not stored.

1. `uv sync` installs it (the `ocr` package group is on by default).
2. Download the model files once (about 36 MB, into `backend\ocr_models\`, which git ignores). `run.bat --setup` already does this:

   ```powershell
   cd backend; uv run python -m app.ocr.reader
   ```

3. Restart the backend.

Without the package group or the model files, **Read a photo** says the reader is not set up, and CSV/Excel upload still works. To leave the reader out entirely, use `uv sync --locked --no-group ocr`.

---

## 4. Frontend

```powershell
cd frontend
npm ci
Copy-Item .env.sample .env
```

`frontend/.env` configures `API_URL` (where Vite proxies `/api`) and `PORT` (the Vite dev server port).

---

## 5. Run

From the repository root:

```powershell
.\run.bat
```

`run.bat`:

1. checks that PostgreSQL answers on the host and port from `backend/.env` `DATABASE_URL`,
2. checks that the database is at the latest migration (use `run.bat --migrate` to apply pending Alembic migrations),
3. checks that the configured backend and frontend ports (from `frontend/.env`, defaulting to `8000` and `5173`) are free,
4. starts the backend (FastAPI) and the frontend (Vite) together in the same window,
5. prints a banner with both addresses and the API docs (`<backend_url>/docs`) once both answer.

Both servers' messages appear in that one window. **Ctrl+C**, or closing the window, stops both.

Open the frontend URL and sign in with the admin password.

Check the backend on its own at `<backend_url>/api/health`. It should return `{"status": "ok", "db": "connected"}`.

To start the pieces by hand instead:

```powershell
cd backend; uv run fastapi dev main.py --port 8000 --host 127.0.0.1
```

```powershell
cd frontend; npm run dev
```

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `password authentication failed for user "postgres"` | Check the username and password in `backend\.env` `DATABASE_URL`. |
| `run.bat`: `Run "run.bat --setup" first.` | `backend\.env`, `frontend\.env`, `frontend\node_modules` or `backend\.venv` is missing. Run `run.bat --setup`. |
| psql says `password authentication failed for user Admin` (your Windows user name) | psql defaults to your Windows user name. Pass the user explicitly, e.g. `scripts\psql.bat postgres matrix`. |
| Slow or failed DB connections | Use `127.0.0.1` everywhere, not `localhost`. |
| `run.bat`: "PostgreSQL is not ready" | Start the PostgreSQL service from an administrator shell (e.g. `net start postgresql-x64-18`), and verify host/port in `backend\.env`. |
| `run.bat`: "A migration is pending" | Run `run.bat --migrate` (or review and apply `backend\sql\*.sql`). |
| `run.bat` cannot find uv | Put uv on `PATH`, or install it to `%APPDATA%\Python\Python315\Scripts\uv.exe`. |
| Health shows `"db": "down"` | Check `DATABASE_URL` in `backend\.env` and confirm PostgreSQL is running. |
| Sign-in says "Too many attempts" | Login is throttled after repeated failures. Wait the number of seconds shown. |
| Need sample data or a clean slate in the dev database | Run `run.bat --seed` (`--reset` wipes school tables first; `--large` loads a larger campus; `ENV=dev` only). See [backend/README.md](backend/README.md). |
| Run the UI (end-to-end) tests | Start `run.bat`, then run `cd frontend; npx playwright test --config=e2e/playwright.config.ts`. |
| `run.bat`: "Port ... is already in use" | Another `run.bat` window is probably still running: close it, or stop the process on that port. To use other ports, pass `run.bat -BackendPort <port> -FrontendPort <port>` and update `API_URL`/`PORT` in `frontend\.env` and `ALLOWED_ORIGINS` in `backend\.env`. |
| Saving or reading a photo fails with HTTP 403 while Vite runs on another port (for example 5174) | The backend only accepts changes from the origins in `ALLOWED_ORIGINS` (5173 by default). Stop whatever holds port 5173 (often an older `run.bat` window or a separate `npm run dev`), or add the new origin to `ALLOWED_ORIGINS` in `backend\.env` and restart the backend. |
| **Read a photo** says the reader is not installed, or its model files are missing | Run `uv sync --locked` and `uv run python -m app.ocr.reader` in `backend\`, then restart the backend. |
| **Read a photo** finds no rows, or many wrong codes | Retake the photo straight on, in good light, with the whole page in view and nothing cut off. Faded print can turn a 6 into a 5; check flagged rows (**Similar Code Found**) before saving. |

---

## Data rules

- The app never deletes business data. A "delete" archives the row (`archived_at`) so history is kept.
- Hard deletes, `B0_downgrade.sql` and the sample seed are for development databases only.
