# Deploying Goblins to Coolify

Three apps + the existing Postgres:

| App | Source | Build | Domain | Notes |
|-----|--------|-------|--------|-------|
| **frontend** | repo, base dir `frontend/` | `frontend/Dockerfile` | `goblins.rachitshah.dev` | static SPA via nginx |
| **api** | repo, base dir `backend/` | `backend/Dockerfile` | `api.goblins.rachitshah.dev` | also hosts the mock route; runs migrations on start |
| **worker** | repo, base dir `backend/` | `backend/Dockerfile` | none (internal) | start command overridden to the worker |
| Postgres | existing Coolify resource | — | — | database `goblins` |

The api and worker share **one image** (`backend/Dockerfile`); only the start command differs.

## Prerequisites
- The `goblins` database exists on the Coolify Postgres.
- Your OpenRouter API key.
- DNS: `goblins.rachitshah.dev` → frontend app, `api.goblins.rachitshah.dev` → api app (Coolify shows the target; it provisions TLS automatically).

## 1. API app
- Build: Dockerfile, base directory `backend`.
- Port: `3000`. Domain: `api.goblins.rachitshah.dev`.
- Start command: default (`pnpm deploy:api` → runs migrations, then serves).
- Environment:
  ```
  DATABASE_URL=postgresql://<user>:<pass>@<internal-postgres-host>:5432/goblins
  API_PORT=3000
  GRADING_MODEL=openrouter
  OPENROUTER_API_KEY=<your key>
  OPENROUTER_MODEL=google/gemini-2.5-flash
  CORS_ALLOWED_ORIGINS=https://goblins.rachitshah.dev
  ```
  Use the **internal** Postgres host (Coolify's Postgres resource shows it) — not a tunnel.

## 2. Worker app
- Same repo / Dockerfile / base directory `backend`. **No domain.**
- Start command: `pnpm deploy:worker`.
- Environment:
  ```
  DATABASE_URL=<same internal Postgres URL>
  GRADING_MODEL=openrouter
  OPENROUTER_API_KEY=<your key>
  OPENROUTER_MODEL=google/gemini-2.5-flash
  MOCK_MODEL_URL=http://<api-app-internal-host>:3000   # only used by load tests
  # Optional tuning:
  WORKER_CONCURRENCY=10
  ```
  `MOCK_MODEL_URL` points at the API app's **internal** Coolify hostname. It's only used for synthetic (load-test) submissions; real grading never needs it.

## 3. Frontend app
- Build: Dockerfile, base directory `frontend`.
- Build argument: `VITE_API_BASE=https://api.goblins.rachitshah.dev` (baked in at build time).
- Port: `80`. Domain: `goblins.rachitshah.dev`.

## Migrations
The API container runs `pnpm migrate` on startup (`deploy:api`), so the schema is applied/updated automatically on each deploy. The worker does not migrate (avoids a race); its poll loop tolerates a not-yet-migrated DB and recovers once the API finishes.

## Running a load test against the deployed instance
No env change, no redeploy (per [docs/adr/0004](docs/adr/0004-fold-mock-into-api.md)): synthetic submissions route to the mock automatically.
```sh
# point the seed at the deployed DB, then drive the deployed API
cd backend && DATABASE_URL=<prod-or-tunneled-url> STUDENTS=300 QUESTIONS=3 pnpm seed:load
API_BASE=https://api.goblins.rachitshah.dev k6 run ../load-test/spike.js
cd backend && DATABASE_URL=<...> pnpm clean:load
```

## Sanity checks after deploy
- `https://api.goblins.rachitshah.dev/health` → `ok`
- `https://goblins.rachitshah.dev` loads; create an assignment → publish → join → submit → real grade appears.
- `https://api.goblins.rachitshah.dev/api/metrics/queue` → queue counts.
