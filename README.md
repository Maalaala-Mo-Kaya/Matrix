# Sched Matrix

Class scheduling system for ACLC College of Mandaue.

**Stack:** React 19, Vite, Tailwind CSS v4 and Tamagui (frontend, Feature-Sliced Design); FastAPI, SQLAlchemy and PostgreSQL (backend).

## Docs

- [SETUP.md](SETUP.md): full Windows setup (PostgreSQL, backend, frontend)
- [backend/README.md](backend/README.md): API, CLI and migrations
- [frontend/README.md](frontend/README.md): UI development

## Quick start

```powershell
.\run.bat --setup   # one time: database, dependencies, .env files, admin
.\run.bat           # starts the backend and frontend dev servers (ports from .env)
```

Other `run.bat` commands:

- `.\run.bat --migrate` — apply pending Alembic migrations (`alembic upgrade head`)
- `.\run.bat --seed` — idempotently seed dev admin and sample campus (`ENV=dev` only; supports `--reset` and `--large`)
- `.\run.bat --help` — show all CLI flags and options

UI tests: with `run.bat` running, run Playwright from `frontend\`:

```powershell
cd frontend
npx playwright test --config=e2e/playwright.config.ts
```

User manual for the scheduling administrator: [MANUAL.md](MANUAL.md).
