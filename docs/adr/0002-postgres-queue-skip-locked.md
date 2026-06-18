# 0002 — Postgres-backed grading queue using `FOR UPDATE SKIP LOCKED`

## Context

Grading is asynchronous: the API accepts a submission, persists it, and returns immediately; a pool of workers grades it later by calling a model (see [infra.md](../../infra.md) §3–4). On a testing day, submissions arrive in bursts, so we need a durable queue that absorbs spikes, lets multiple workers pull work concurrently without double-grading, and survives restarts. We also already have a Postgres instance on the VPS and want to keep the deployment minimal.

## Decision

Use **Postgres itself as the work queue**, not a separate broker. The `submission` table is the queue; `status` is the queue state (`pending → grading → graded / failed`). Workers claim work with:

```sql
SELECT ... FROM submission
WHERE status = 'pending'
ORDER BY created_at
FOR UPDATE SKIP LOCKED
LIMIT n;
```

and flip the claimed rows to `grading` inside the same transaction. `SKIP LOCKED` lets concurrent workers grab disjoint rows without blocking each other. An index on `submission(status, created_at)` serves this query. A reaper resets rows stuck in `grading` (where `updated_at` is older than a timeout) back to `pending`.

## Consequences

**Positive**
- Zero extra infrastructure — reuses the existing Postgres; nothing new to deploy or operate.
- Durable by default: the queue is normal table rows, so a crash never loses work.
- The claim transaction gives us at-most-once grading (no double model spend) and natural backpressure.
- The same rows are our metrics source: `count(pending)` = backlog, `count(grading)` = in-flight.

**Negative / trade-offs**
- Polling adds query load and a small latency floor versus a push-based broker; tunable via poll interval and batch size.
- At very high throughput, queue contention and table bloat (dead tuples from frequent status updates) become a concern. This is a deliberate scale ceiling — [infra.md](../../infra.md) §7 documents graduating to Redis/BullMQ or SQS at ~100k+.
- Requires a reaper to recover rows orphaned by worker crashes; without it, a dead worker strands its `grading` rows.
