# Matrix frontend

![React](https://img.shields.io/badge/React-243447?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-243447?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-243447?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-243447?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-243447?logo=nodedotjs&logoColor=white)
![npm](https://img.shields.io/badge/npm-243447?logo=npm&logoColor=white)
![ESLint](https://img.shields.io/badge/ESLint-243447?logo=eslint&logoColor=white)

The Matrix web interface uses React, TypeScript, and Vite.

## Local setup

Install Node.js 24 with npm. From the repository root, run these commands.

```cmd
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Edits to files in `src/` appear in the browser while the server is running. Press Ctrl+C to stop it.

Until the backend is ready, `npm run dev` serves a mock API backed by a JSON file. See [Mock database](#mock-database). To use the real backend instead, set `API_URL` (see [API modes](#api-modes)) and follow the [backend setup](../backend/README.md) in a second terminal.

## Development commands

Run these from `frontend/`.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check the source with ESLint. |
| `npm run build` | Type-check the project and create the production build in `dist/`. |
| `npm test` | Run the Vitest suite once. |
| `npm run preview` | Serve the production build locally after building it. |
| `npm run mockdb:reset` | Restore the mock database to its default values. |

## Mock database

> **Dev only.** This file holds plain-text development values. The real backend stores only hashes.

While `npm run dev` runs, Vite serves the `/api` routes from a JSON file, so the login and password-recovery screens work without the backend.

| File | Purpose |
| --- | --- |
| `mock-server/seed.json` | The committed default values: the admin password and the security questions with their answers. |
| `mock-server/db.json` | The live copy, which is ignored by git. It's created from the seed on first use, and every login, reset and theme change is saved here. |

**Find the dev password or the answers** in `mock-server/db.json`, or in `seed.json` if `db.json` doesn't exist yet.

**Change the password or the questions:**
- *For this machine only:* edit `mock-server/db.json`. Changes apply on the next request, with no restart.
- *For everyone:* edit `mock-server/seed.json`, commit it, then run `npm run mockdb:reset`.

**Start over** (for example after a lockout or a forgotten reset password): `npm run mockdb:reset`.

The mock serves the same routes the FastAPI backend will provide:
- `GET /api/auth/session`
- `POST /api/auth/login`, which sets an HttpOnly session cookie
- `POST /api/auth/logout`
- `GET` and `PUT /api/auth/recovery/questions`. The `PUT` needs a session, and the answers are never returned.
- `POST /api/auth/recovery/verify`
- `POST /api/auth/recovery/reset`
- `PUT /api/preferences/theme`

## API modes

| Setting | Effect |
| --- | --- |
| *(nothing)* | `npm run dev` uses the mock database above. Tests use an in-browser mock. |
| `API_URL=http://127.0.0.1:8002` (in `frontend/.env.local` or the shell) | Vite proxies `/api` to that backend, and the mock server turns off. |
| `VITE_API_MODE=mock` | Forces the in-browser localStorage mock, with no server needed. |

