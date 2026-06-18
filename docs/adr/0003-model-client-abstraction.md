# 0003 — One model-client interface, mock and real implementations

## Context

Every grade is a model call, which costs money and latency. We need to load-test the grading pipeline **repeatedly and cheaply** without spending the model budget (see [infra.md](../../infra.md) §2, §5). At the same time, the path we load-test must be the path that runs in production — otherwise the test proves nothing about the real system. The real model is reached over HTTP (OpenRouter, OpenAI-compatible); the load-test stand-in must behave like an external HTTP dependency too, not an in-process shortcut.

## Decision

Define a single `ModelClient` service (an Effect tag) with one operation: grade a submission given its image and rubric, returning `{ score, reasoning, confidence }`. Provide **two layers**:

- `OpenRouterModelClient` — calls the real OpenRouter `POST /v1/chat/completions`.
- `MockModelClient` — calls the **mock-model service** at `POST /v1/chat/completions`, which samples a configurable latency, injects 429/5xx errors at a configurable rate, and returns a grade-shaped JSON body.

The active layer is selected by the `GRADING_MODEL` config (`mock | openrouter`). The worker always issues the same HTTP request; only the base URL changes. The mock is a **separate service**, not an API route, so it shares no process resources with the API or worker (protecting the latency metrics we measure) and so the worker's real HTTP path — connection handling, timeouts, retry/backoff — is exercised identically in both modes.

## Consequences

**Positive**
- Load tests cost $0 and are infinitely repeatable while exercising the production code path.
- The mock injects failures, so we test retry/backoff and error handling, not just a happy-path sleep.
- Swapping mock ↔ real is a config flag; no code change.
- Latency profiles can be calibrated from a short real-OpenRouter run and fed into the mock.

**Negative / trade-offs**
- One more deployable service to run on Coolify (a small price; see [infra.md](../../infra.md) §9).
- The mock's fidelity is only as good as its configured latency/error model; it can't reproduce real-model failure modes we haven't anticipated. A periodic real calibration run mitigates drift.
- Self-reported model confidence is not calibrated; we use it only as a triage signal for teacher review, never as ground truth (see [product.md](../../product.md) §6.4).
