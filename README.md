# Sched Matrix

Class scheduling system for ACLC College of Mandaue.

**Stack:** React 19, Vite, Tailwind CSS v4 and Tamagui (frontend, Feature-Sliced Design); FastAPI, SQLAlchemy and PostgreSQL (backend).

## Docs

- [SETUP.md](SETUP.md): full Windows setup (PostgreSQL, backend, frontend)
- [backend/README.md](backend/README.md): API, CLI and migrations
- [frontend/README.md](frontend/README.md): UI development

## Quick start

```powershell
.\setup.bat   # one time: database, dependencies, .env files, admin
.\run.bat     # starts the backend (8002) and the frontend dev server
```

Development data: `scripts\sim_inject.bat` loads a large simulated campus, and `scripts\sim_reset.bat` empties the school data again. Both are for development databases only.
