# Load Testing the Grading Pipeline

A repeatable, **$0** load test of the Goblins grading path. It drives the real
`POST /api/submissions/:id` → queue → worker → model flow (see [infra.md](../infra.md)).

**Safe to run against the live instance.** The seed marks its assignment
`synthetic = true`; the worker routes synthetic submissions to the **mock**
model and everything else to the real model — per job. So a load test costs
nothing and never disturbs real student grading, with **no env change or
redeploy** (the deployed instance keeps `GRADING_MODEL=openrouter`). Locally you
can also just set `GRADING_MODEL=mock` to send everything to the mock.

## What it measures

- **`submit_latency`** — how fast the API accepts a submission under spike (this must stay low even when the backlog is large).
- **`time_to_grade`** — end-to-end time from submit to a graded result (queue wait + model latency).
- **`graded_rate`** — fraction of followed submissions that reach `graded`.
- **`http_req_failed{name:submit}`** — submit error rate.

Thresholds in `spike.js` encode the ship/no-ship call.

## Prerequisites

- Backend running: **api** and **worker** (the mock grader is an API route — see ADR 0004).
- `k6` installed (`brew install k6`).
- The worker's `MOCK_MODEL_URL` points at the API (default `http://localhost:3000`).

## Run

```sh
# 1. Seed submissions (scale with STUDENTS / QUESTIONS). Writes submissions.json here.
cd backend && STUDENTS=300 QUESTIONS=3 pnpm seed:load

# 2. (optional) watch the queue drain in another terminal
watch -n1 'curl -s localhost:3000/api/metrics/queue'

# 3. Run the spike
k6 run load-test/spike.js

# 4. Clean up the seeded rows
cd backend && pnpm clean:load
```

## Tuning knobs (env)

- Seed: `STUDENTS`, `QUESTIONS`.
- k6: `API_BASE`, `PEAK_RATE`, `START_RATE`, `HOLD`, `RAMP`, `MAX_VUS`, `PRE_VUS`.
- Worker throughput: `WORKER_CONCURRENCY`, `WORKER_BATCH_SIZE`, `WORKER_POLL_INTERVAL_MS`.
- Mock realism: `MOCK_LATENCY_P50_MS`, `MOCK_LATENCY_P95_MS`, `MOCK_ERROR_RATE`.

To prove resilience, raise `MOCK_ERROR_RATE` (e.g. `0.2`) and confirm retries +
the reaper keep the pipeline correct — no rows stuck in `grading`, no double grades.

See [REPORT.md](REPORT.md) for results and the scaling story.
