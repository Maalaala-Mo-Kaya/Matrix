# Sched Matrix — Setup

This guide sets up Sched Matrix on one Windows PC: PostgreSQL, the FastAPI backend (`backend/`) and the React frontend (`frontend/`). The frontend calls the backend through `/api`, and the backend stores everything in PostgreSQL.

The application connects to PostgreSQL as the superuser **`postgres`** (the account the PostgreSQL installer creates): there is one database user and no separate application role. That is fine on a single local PC. On a shared or production server, use a separate least-privilege role instead.

---

## Quick setup

1. Install the prerequisites in section 1 (PostgreSQL 18+, uv, Node.js 24, Git) and make sure the PostgreSQL service is running.
2. Add the `postgres` password to `%USERPROFILE%\.postgres\pgpass.conf`. The backend needs this line to connect, and without it psql prompts for the password.

   ```text
   127.0.0.1:5432:*:postgres:<postgres password>
   ```

3. From the repository root run:

   ```powershell
   .\setup.bat
   ```

   It creates the `matrix` database, applies the schema, installs backend and frontend dependencies, downloads the prospectus photo reader's models (about 36 MB, see section 3.2), creates the `.env` files and asks for the app admin password and security questions. It is safe to re-run: finished steps are skipped and nothing is dropped or overwritten. If the model download fails (for example offline), setup continues and says to run `scripts\ocr_models.bat` later.

   | Switch | Effect |
   | --- | --- |
   | `-DbName <name>` | Database name (default `matrix`). |
   | `-SampleData` | Development only: load the sample school data when `courses` is empty. |
   | `-DevAdmin` | Development only: create the app admin with `init-admin --defaults` (needs `ENV=dev` and `backend/seed/dev_admin.local.json`, copied from `dev_admin.local.json.sample`). |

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
| Internet | first setup | uv, npm and the photo reader's models download packages once. After that the app runs offline. |

Install uv from PowerShell:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

> **Always use `127.0.0.1`, never `localhost`.** On Windows `localhost` can resolve to `::1` (IPv6), which does not match the pgpass entries and can make connections slow or fail.

---

## 2. Database

### 2.1 Password file (pgpass)

Passwords never go into the repository or `.env` files. PostgreSQL clients and the backend read them from a pgpass file.

1. Create `%USERPROFILE%\.postgres\pgpass.conf` with one line (fill in your own password). The backend needs it to connect:

   ```text
   127.0.0.1:5432:*:postgres:<postgres password>
   ```

2. Point `PGPASSFILE` at it for your user (open a new terminal afterwards):

   ```powershell
   setx PGPASSFILE "$env:USERPROFILE\.postgres\pgpass.conf"
   ```

`scripts\psql.bat` and `run.bat` also default to this path.

### 2.2 Database

Make sure the PostgreSQL service is running (from an administrator shell: `net start postgresql-x64-19`). Then open psql as `postgres`:

```powershell
scripts\psql.bat postgres postgres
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
| `DATABASE_URL` | `postgresql+asyncpg://postgres@127.0.0.1:5432/matrix` (no password: it comes from pgpass) |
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
2. Download the model files once (about 36 MB, into `backend\ocr_models\`, which git ignores). `setup.bat` already does this:

   ```powershell
   scripts\ocr_models.bat
   ```

3. Restart the backend.

Without the package group or the model files, **Read a photo** says the reader is not set up, and CSV/Excel upload still works. To leave the reader out entirely, use `uv sync --locked --no-group ocr`.

To check it, with `run.bat` running, run `scripts\ocr_api_check.bat`. It sends the sample photos in `docs\ocr\samples\` (kept local, not in git) to the API and writes the time, rows read and accuracy to `docs\ocr\api\report.md`. It signs in with `backend\seed\dev_admin.local.json` and saves nothing.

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
3. checks that ports 8002 and 5173 are free (it stops if another `run.bat` window still holds them),
4. starts the backend (FastAPI on `http://127.0.0.1:8002`) and the frontend (Vite on `http://127.0.0.1:5173`) together in the same window,
5. prints a banner with both addresses and the API docs (`http://127.0.0.1:8002/docs`) once both answer.

Both servers' messages appear in that one window. **Ctrl+C**, or closing the window, stops both.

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

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `password authentication failed for user "postgres"` | The pgpass `postgres` line is missing or wrong. Add or fix `127.0.0.1:5432:*:postgres:<password>` in `pgpass.conf`. |
| `run.bat`: "Run setup.bat first." | `backend\.env`, `frontend\.env`, `frontend\node_modules` or `backend\.venv` is missing. Run `setup.bat`. |
| psql says `password authentication failed for user Admin` (your Windows user name) | psql defaults to your Windows user name. Pass the user explicitly, e.g. `scripts\psql.bat postgres matrix`. |
| Slow or failed DB connections | Use `127.0.0.1` everywhere, not `localhost`. |
| `run.bat`: "PostgreSQL is not ready" | Start the service from an administrator shell: `net start postgresql-x64-19`. If PostgreSQL is installed elsewhere, set `PGBIN` to its `bin` folder. |
| `run.bat`: "A migration is pending" | Review and apply the new SQL in `backend\sql\` (section 2.3), then run it again. |
| `run.bat` cannot find uv | Put uv on `PATH`, or install it to `%APPDATA%\Python\Python315\Scripts\uv.exe`. |
| Health shows `"db": "down"` | Check `DATABASE_URL`, that `PGPASSFILE` is set in the shell that started the backend, and that the pgpass line matches host, port, database and user exactly. |
| Sign-in says "Too many attempts" | Login is throttled after repeated failures. Wait the number of seconds shown. |
| Need a big dataset, or a clean slate, in the dev database | `scripts\sim_inject.bat` loads a generated campus (empty school tables, `ENV=dev`); `scripts\sim_reset.bat` empties school data but keeps the admin login and reference data. See "Simulation data" in `backend\README.md`. |
| Run the UI (end-to-end) tests | Start `run.bat`, then `scripts\run_e2e.bat` (optionally a spec name, e.g. `01-auth`, or `--headed`). It checks both servers, reads the dev password from `backend\seed\dev_admin.local.json` without printing it, and offers a simulation reset afterwards. |
| `run.bat`: "Port 8002 (or 5173) is already in use" | Another `run.bat` window is probably still running: close it, or stop the process on that port. To use other ports, run `scripts\run.ps1 -BackendPort <port> -FrontendPort <port>`, and change `API_URL` in `frontend\.env` and `ALLOWED_ORIGINS` in `backend\.env` to match. |
| Saving or reading a photo fails with HTTP 403 while Vite runs on another port (for example 5174) | The backend only accepts changes from the origins in `ALLOWED_ORIGINS` (5173 by default). Stop whatever holds port 5173 (often an older `run.bat` window or a separate `npm run dev`), or add the new origin to `ALLOWED_ORIGINS` in `backend\.env` and restart the backend. |
| **Read a photo** says the reader is not installed, or its model files are missing | Run `uv sync --locked` in `backend\`, then `scripts\ocr_models.bat`, and restart the backend. |
| **Read a photo** finds no rows, or many wrong codes | Retake the photo straight on, in good light, with the whole page in view and nothing cut off. Faded print can turn a 6 into a 5; check flagged rows (**Similar Code Found**) before saving. |

---

## Data rules

- The app never deletes business data. A "delete" archives the row (`archived_at`) so history is kept.
- Hard deletes, `B0_downgrade.sql` and the sample seed are for development databases only.
