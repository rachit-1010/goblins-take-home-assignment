# 0004 — Fold the mock grader into the API (supersedes part of 0003)

## Context

[ADR 0003](0003-model-client-abstraction.md) ran the mock model as a **separate
service** for resource isolation and HTTP-path fidelity. Two things changed
since: (1) model selection is now **per-submission** — the worker routes only
`synthetic` (load-test) submissions to the mock and all real submissions to
OpenRouter — so the mock is exercised *only* during load testing; and (2) we
want to **minimise Coolify containers** for the deployment. A whole always-on
service that only serves load-test traffic isn't worth a container.

## Decision

Serve the mock grader **inside the API** at `POST /v1/chat/completions`
(`api/src/http/mockModelRoutes.ts`) instead of as a standalone service. The
worker's mock `ModelClient` points `MOCK_MODEL_URL` at the API. The standalone
`@goblins/mock-model` package is removed. Deployment is now **api + worker +
Postgres** (+ frontend), with no separate mock container.

The HTTP-path fidelity from 0003 is preserved: the worker still makes a real
HTTP call to `/v1/chat/completions`, identical to the OpenRouter path — only the
base URL differs. `Effect.sleep` is fiber-based, so simulating latency for many
concurrent mock calls doesn't block the API event loop.

## Consequences

**Positive**
- One fewer container to build, deploy, and operate.
- Load tests still run against the live instance for $0 (synthetic routing), with no env change or redeploy.
- The real grading path is completely unaffected — it never touches the mock.

**Negative / trade-offs**
- During a load test the API serves both submit/poll traffic **and** the mock grading calls, so the measured submit latency is somewhat inflated by the mock's own load on the same process. This is the resource-isolation property 0003 had and we are knowingly giving up; the load-test report notes it when interpreting numbers.
- If we later need clean, isolation-grade latency measurements, the mock can be split back out into its own service — the worker already reaches it purely by URL, so only `MOCK_MODEL_URL` would change.
