# 0001 — Monorepo with a shared core and full Effect stack

## Context

The backend is three independently deployable services — an **API** (accepts submissions), a **worker** (grades them), and a **mock-model** service (stands in for the real LLM during load tests). They are separate processes (see [infra.md](../../infra.md) §9) but share a great deal: the domain model, the database layer, configuration, and the model-client interface. We need a project structure that lets these services share code without coupling their deployments, and a runtime/framework choice for the backend.

## Decision

Use a **pnpm-workspaces monorepo** with one shared `core` package and one package per service (`api`, `worker`, `mock-model`). Build the backend on the **full Effect stack**: `effect` (incl. `Schema`) for the core, `@effect/platform` + `@effect/platform-node` for HTTP and the runtime, and `@effect/sql` + `@effect/sql-pg` for Postgres access and migrations.

Code is organised in one-directional layers per [CLAUDE.md](../../CLAUDE.md): `repositories` (data access) ← `services` (business logic) ← `http` (presentation). Each layer is an Effect service expressed as a tag + layer, so dependencies are explicit and swappable (e.g. the mock vs real model client).

Shared code is consumed as an internal "live types" package: `@goblins/core` exports its TypeScript source directly (no build step in dev), resolved through pnpm's workspace symlinks for both `tsx` (runtime) and `tsc` (typecheck).

## Consequences

**Positive**
- Services share one source of truth for the data model and DB layer; a schema change can't drift between them.
- Each service stays an independent deploy target on Coolify.
- Effect's layer system makes the mock/real model swap and the repository boundaries a configuration concern, not a code fork.
- No build step in development — `tsx` runs the source and `tsc --noEmit` typechecks the whole workspace at once.

**Negative / trade-offs**
- Effect has a real learning curve; routine CRUD is more verbose than in plain TypeScript. We accept this because the team builds in Effect and the concurrency story (worker pool, rate limiting, retry) is where Effect pays for itself.
- The "live types" approach means a production Docker build must still compile or bundle each service; we defer that to the deployment step.
- A monorepo adds a small amount of tooling ceremony (workspace config, per-package tsconfig) versus a single package.
