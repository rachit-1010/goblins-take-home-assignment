# Load test write-up

## How to run it

```sh
brew install k6
k6 run load-test/spike.js
```

The submissions it creates are flagged `synthetic`, so they grade against the
built-in mock API instead of a real OpenRouter call — it costs nothing, re-runs
whenever, and **real student grading is never touched**. Watch it live at
`GET /api/metrics/queue`.

## What I tested

A testing-day spike: ramp to 50 submissions/sec and hold. Mock API latency is tuned
to match a real `gemini-2.5-flash` call.

**This setup runs a single grading worker.** That's deliberate — it gives a clean
per-worker number, and the main way to scale is to run more of them (below).

## What held up
- Submitting stays fast under load: **~230ms p95, zero failed requests.** The API
  just saves the work and returns, so a spike doesn't clog it.
- **0 failures** 
- The backlog always drained back to zero. No stuck jobs, no double-grading.

## The limit (one worker)
- One worker grades **~9-10/sec** (last run: 700 graded in ~75s, clearing a peak
  backlog of ~400). A bigger spike just queues up and drains at that rate, so
  during a burst the last submissions wait ~20-55s for their score.
- **The single biggest lever is more workers.** They pull from the same Postgres
  queue via `FOR UPDATE SKIP LOCKED`, so adding worker containers increases
  throughput ~linearly with **no code change** — 5 workers ≈ ~45/sec, 10 ≈ ~90/sec.

## Scaling higher (1K → 10K → 100K → 1M students)

- **1K**: the current single worker already clears a
  classroom burst in a couple of minutes; run a few workers for in parallel to support this scale.
- **10K**: Concurrency improvements per worker - currently each worker pulls a batch of 50 submissions and runs the openrouter API call. Next batch is not pulled in until all the submissions in the current batch are graded. There is massive scope for concurrency improvements per worker.
- **100K and beyong**: a managed queue (SQS/Kafka) with autoscaled, stateless workers scaling on
  queue depth

## Bottom line
Solid for classroom scale on a single worker: accepting is fast, nothing
breaks, the backlog drains cleanly. Going bigger is mostly "run more workers" plus a
couple of well-understood optimizations.
