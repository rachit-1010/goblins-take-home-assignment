# Infra Vision — Grading Pipeline & Load Testing

> Source-of-truth vision document. Changes require the owner's explicit sign-off.

## 1. Context

Every grade is a model call, so grading **costs time and money** and is the part of the system most exposed to load. On a testing day, a class works through an assignment within the same window — submissions arrive in **bursty spikes**, not a smooth stream, and the pipeline has to absorb them.

The brief cares most about the **infra itself**: can we deploy it, run a real load test against it, and trust the result enough to make a **ship / no-ship** call? And critically — can we run that test **repeatedly and cheaply**, without torching the model budget?

This document defines the grading pipeline, the load-testing setup, and the scaling story from 1K → 1M students.

## 2. Two Problems, One Trick

1. **Reliability under spikes** — accept submissions fast, grade them in the background, never drop or double-grade one, and drain the backlog gracefully after a burst.
2. **Cheap, repeatable testing** — a **mock model endpoint** stands in for the real LLM so load tests cost **$0** and can run as often as we like. An optional toggle hits real OpenRouter for a short calibration run to set realistic latency numbers.

## 3. Architecture

```
Student submit (PNG)
        │
        ▼
   [ API ]  ──writes submission row (status=pending, image=bytea)──▶ [ Postgres ]
        │                                                                  ▲
        └── returns 202 immediately ──▶ client polls for result           │
                                                                           │
   [ Worker(s) ] ──claim pending row (FOR UPDATE SKIP LOCKED)─────────────┘
        │           flip pending → grading
        ▼
   model call ──▶ [ mock route in API ]  (synthetic/load-test) or real OpenRouter
        │
        └── write score/reasoning/confidence, status → graded (or failed)
```

- **Submit is async.** The API persists the submission as `pending` and returns immediately (HTTP 202). The student UI shows "grading…" and **polls** for the result (polling chosen over SSE/WebSocket for MVP simplicity).
- **Postgres is the queue.** No Redis, no external broker. Workers pull work with `SELECT … FOR UPDATE SKIP LOCKED`, which fits the existing VPS + Postgres setup and keeps the deployment minimal. The scaling section documents when you'd graduate off it.
- **Workers are a separate deployment** (separate Coolify service), horizontally scalable to N replicas, each with bounded internal concurrency.
- **The model call is abstracted** behind one interface with two implementations: `mock` (default for load tests) and `openrouter` (real grading + calibration), selected by env var.

## 4. Queue & Status Lifecycle

`submission.status`: `not_started → pending → grading → graded / failed`

- **`not_started`** — student enrolled (joined the assignment) but hasn't submitted this question yet. Not in the queue.
- **`pending`** — submitted and **sitting in the queue, unclaimed**. Waiting in line.
- **`grading`** — a worker has **claimed it and is actively calling the model**. The `pending → grading` flip happens inside the `SKIP LOCKED` transaction and is the claim that prevents two workers from double-grading (and double-spending).
- **`graded`** — model returned; `score`, `reasoning`, `confidence` written.
- **`failed`** — grading failed after retries; `error` populated.

Why `pending` and `grading` are distinct states (load-bearing):
1. **Concurrency safety** — the transition is the claim; without it, workers could double-grade.
2. **The metrics that matter** — `count(pending)` = **backlog/queue depth**; `count(grading)` = **in-flight model calls**. Time in `pending` = **queue wait**; time in `grading` = **model latency**. Watching `pending` balloon and drain during a spike is the core ship/no-ship signal.
3. **Crash recovery** — if a worker dies mid-call the row is stuck in `grading`; a reaper finds stale `grading` rows (`updated_at` older than a timeout) and resets them to `pending`. Impossible to distinguish "stuck" from "waiting" if they share a state.

### Reliability mechanics
- **Bounded model concurrency** per worker (semaphore) to respect provider limits and control cost.
- **Rate limiting** against the provider.
- **Retry with backoff** on 429/5xx, capped by `attempts`; exhausted retries → `failed`.
- **Idempotency** — a submission is graded at most once via the claim; retries are safe because they operate on the same row/state machine.
- **Reaper** for stale `grading` rows.

## 5. Mock Model Endpoint

An OpenAI-compatible `POST /v1/chat/completions` endpoint **served by the API**
(folded in to avoid a separate container — see [ADR 0004](docs/adr/0004-fold-mock-into-api.md)),
built for **fidelity where it matters for load**:

- **Configurable latency distribution** (e.g. p50/p95 calibrated from a short real OpenRouter run).
- **Error / 429 injection** at a configurable rate, so we test retry/backoff and failure handling — not just a happy-path sleep.
- **Accepts realistic image-sized payloads.** It ignores the bytes, but the pipeline still carries them, so DB writes and serialization are tested at true payload size.
- **$0 per call** → unlimited repeatable runs.

Toggle: `GRADING_MODEL=mock | openrouter`. Default `mock`. `openrouter` is used for a short calibration run to source realistic latency numbers and to sanity-check real grading.

## 6. Load Testing

- **Tool: k6.** Standard, scriptable, great percentile metrics, easy spike/ramp profiles, cheap to re-run. The pipeline stays in Effect; k6 just drives it.
- **Load profile models a testing day:** classes of ~30 students submitting within a window, arriving in **bursts**. Unit: **1 student = N grade calls** (one per question). Class count is parameterized to scale the load (toward 1K → 1M students).
- **Payloads are representative** (image-sized) so the test exercises real DB/serialization cost.
- **Repeatable & cheap** — points at a deployment running the mock model; runs cost nothing and can be repeated at will.

### Metrics → ship/no-ship
- **Accept latency** under spike (submit should stay fast regardless of backlog).
- **End-to-end grade latency** p50 / p95 / p99.
- **Throughput** (grades/sec).
- **Queue depth over time** (`pending` count) — does it balloon, and does it drain?
- **Error rate** and retry behavior.
- **Time-to-drain** after a spike ends.

The writeup is a **statement of confidence**: what the system reliably handles as it stands, and what we'd change to go higher.

## 7. Scaling Story (1K → 10K → 100K → 1M)

- **1K students** — current architecture as-is. Postgres queue + a few worker replicas comfortably absorb classroom spikes. Images as `bytea` in Postgres are fine at this scale.
- **10K** — scale worker replicas horizontally; tune model concurrency and provider rate limits; add basic queue/latency dashboards and alerts. Postgres queue still holds.
- **100K** — **move images out of Postgres** to object storage (S3/MinIO) — the first thing that bites; the queue carries references, not bytes. Introduce read replicas / connection pooling. Consider partitioning submissions. The Postgres queue starts to feel contention; evaluate a dedicated broker (Redis/BullMQ or SQS) for the work queue.
- **1M** — dedicated managed queue (SQS/Kafka), autoscaled stateless workers, multi-tenant cost controls and per-org rate limiting, aggressive use of cheaper models gated by the **confidence triage** signal, and likely batching/caching strategies. Postgres becomes the system of record, not the queue.

The deliberate MVP choices (Postgres queue, bytea images) are documented precisely so the *first* scaling moves are obvious and defensible — which is the reasoning the brief is evaluating.

## 8. Stack

- **Backend / pipeline: full Effect (TypeScript)** — Effect HTTP via `@effect/platform`, Effect SQL for Postgres, and Effect concurrency primitives (Queue/Semaphore/Schedule/RateLimiter) for the grading pipeline. Matches the team's stated stack and showcases the concurrency story idiomatically.
- **Database: Postgres** (existing on the VPS; a fresh `goblins` database).
- **Frontend: React + Vite SPA** (see [product.md](product.md) §7) consuming the Effect API.
- **Load testing: k6.**
- **Mock grader: an API route** (`/v1/chat/completions`), used only by load tests (see ADR 0004).

## 9. Deployment Topology (Coolify on the owner's VPS)

Services:
1. **web/API** (Effect HTTP; also hosts the mock grader route for load tests).
2. **worker(s)** — separate service, scalable to N replicas.
3. **Postgres** — existing; new `goblins` database.
4. **frontend** — static SPA.

Hardware is not the constraint (dedicated VPS), so the load test probes **our pipeline's** behavior — concurrency, backpressure, queue drain, model-call cost/latency — not the box. The whole thing is deployable and the load test runnable against the deployed environment.

## 10. Engineering Requirements

Per [CLAUDE.md](CLAUDE.md): single-responsibility modules, strict separation of data access / business logic / presentation, DRY, bouncer-pattern early returns for validation and edge cases, descriptive naming, "why" comments, block docs on exported functions, surgical edits only, and **ADRs in `/docs/adr/`** for each significant architectural decision (queue choice, async grading, mock-model abstraction, image storage, etc.) generated before the corresponding code.
