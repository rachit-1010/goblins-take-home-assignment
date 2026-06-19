# Load test write-up

I ran a testing-day spike against the live pipeline (`api.goblins.rachitshah.dev`)
with k6. Load-test submissions are flagged `synthetic`, so they grade against the
built-in mock instead of running a real LLM call on openrouter. So I can hammer it for free, re-run it
whenever, and real student grading is never touched.

Setup: one worker, concurrency 50, mock latency set to match a real
`gemini-2.5-flash` call. The spike ramps to 50 submissions/sec and holds.

## What held up
- Submitting stays fast under load: ~230ms p95, zero failed requests. The API just
  saves the work and returns, so a spike doesn't clog it.
- Nothing broke. 0 failures even with 2% of model calls deliberately erroring; the
  retry logic absorbs them.
- The backlog always drained back to zero. No stuck jobs, no double-grading.

## The limit
- One worker grades about 9/sec. A bigger spike just queues up and drains at that
  rate, so during a burst the last submissions wait ~20-50s for their grade.
- That's already 3x where it started. Bumping worker concurrency from 10 to 50
  (one env var) took throughput from ~3/sec to ~9/sec.

## If I needed more
- The worker grabs work in batches and waits for a whole batch to finish before
  grabbing the next, so it never keeps all 50 slots busy. Streaming the work
  instead should get a single worker to ~25-30/sec.
- After that, more workers scale roughly linearly, until OpenRouter's own rate
  limit becomes the ceiling rather than our code.

## Bottom line
Comfortable for classroom and school scale right now: a class finishes in seconds,
several classes at once still get absorbed. Going bigger is a small worker change
plus more replicas, not a rewrite.

---
Run it yourself: `brew install k6 && k6 run load-test/spike.js`. It seeds and
cleans up its own data over the API, so no DB or `.env` is needed.
