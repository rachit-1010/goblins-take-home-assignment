# Load Testing the Grading Pipeline

A repeatable, **$0** load test of the grading path. It drives the real
`POST /api/submissions/:id` → queue → worker → model flow against the deployed
instance. The submissions it creates are flagged `synthetic`, so they grade
against the built-in mock model instead of OpenRouter — free, infinitely
re-runnable, and **real student grading is never affected** (see ADR 0004 and
`/api/loadtest/*`).

## Run it (only k6 needed)

```sh
brew install k6
k6 run load-test/spike.js
```

That's it — no database, no `.env`, no Node/pnpm. The script seeds its own data
via the API (`/api/loadtest/seed`) in `setup()` and cleans up in `teardown()`.

Point it at a different target (e.g. a local backend) with:

```sh
k6 run -e API_BASE=http://localhost:3000 load-test/spike.js
```

## What it measures

- **`http_req_duration{step:submit}`** — accept latency under spike (must stay low).
- **`time_to_grade`** — submit → graded, end to end.
- **`http_req_failed`** — error rate.

Thresholds in `spike.js` encode the ship/no-ship call. Watch the queue drain live at
`GET /api/metrics/queue`.

## Knobs

- `API_BASE` — target (default: the deployed API).
- `STUDENTS`, `QUESTIONS` — size of the seeded batch (`-e STUDENTS=500`).
- The spike profile lives in the `options` block of `spike.js`.
- Worker throughput is tuned on the worker itself: `WORKER_CONCURRENCY`, `WORKER_BATCH_SIZE`.

## Local CLI seeding (optional, needs DB access)

If you're running the backend locally and want to seed directly against the DB
instead of via the API: `cd backend && pnpm seed:load` (writes `submissions.json`)
and `pnpm clean:load`. Not needed for the k6 run above.

See [REPORT.md](REPORT.md) for results and the scaling story.
