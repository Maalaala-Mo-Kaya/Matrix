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

Install Node.js 24 with npm. Copy `.env.sample` to `.env` and set `API_URL` (the FastAPI backend URL) and `PORT` (the Vite dev server port):

```cmd
cd frontend
npm ci
copy .env.sample .env
npm run dev
```

Open the local URL printed by Vite (configured by `PORT` in `.env`, `5173` by default). Edits to files in `src/` appear in the browser while the server is running. Press Ctrl+C to stop it.

The frontend has no mock: it always talks to the FastAPI backend. `run.bat` at the repository root starts the backend and this dev server together (see the [backend setup](../backend/README.md)). Vite proxies `/api` to `API_URL` from `frontend/.env`.

## Development commands

Run these from `frontend/`.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check the source with ESLint (including FSD layer boundaries). |
| `npm run build` | Type-check the project and create the production build in `dist/`. |
| `npm test` | Run the Vitest suite once. |
| `npm run preview` | Serve the production build locally after building it. |
