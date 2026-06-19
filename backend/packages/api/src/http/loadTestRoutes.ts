import { HttpRouter, HttpServerRequest } from "@effect/platform"
import { LoadTestRepository } from "@goblins/core"
import { Effect, Schema } from "effect"
import { handleErrors, json } from "./responses"

/**
 * Open load-test endpoints so the pipeline can be load-tested over HTTP with no
 * DB credentials or local setup — just `k6 run`. Submissions created here are
 * `synthetic`, so they grade against the mock (free) and never touch real
 * grading. Counts are clamped so a single call can't create unbounded rows.
 *
 * NOTE: intentionally unauthenticated for the demo. In a real deployment this
 * would be gated behind a token or removed.
 */

const SeedBody = Schema.Struct({
  students: Schema.optional(Schema.Number),
  questions: Schema.optional(Schema.Number)
})

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(Math.floor(value), min), max)

const seed = Effect.gen(function* () {
  const repo = yield* LoadTestRepository
  // Tolerate a missing/empty body by falling back to defaults.
  const body: typeof SeedBody.Type = yield* HttpServerRequest.schemaBodyJson(SeedBody).pipe(
    Effect.orElseSucceed(() => ({}))
  )
  const students = clamp(body.students ?? 300, 1, 2000)
  const questions = clamp(body.questions ?? 3, 1, 10)
  return json(yield* repo.seed(students, questions), 201)
}).pipe(handleErrors)

const cleanup = Effect.gen(function* () {
  const repo = yield* LoadTestRepository
  return json({ removed: yield* repo.cleanup() })
}).pipe(handleErrors)

export const loadTestRouter = HttpRouter.empty.pipe(
  HttpRouter.post("/api/loadtest/seed", seed),
  HttpRouter.post("/api/loadtest/cleanup", cleanup)
)
