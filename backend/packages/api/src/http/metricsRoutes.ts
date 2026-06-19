import { HttpRouter } from "@effect/platform"
import { SubmissionRepository } from "@goblins/core"
import { Effect } from "effect"
import { handleErrors, json } from "./responses"

/**
 * Operational metrics for the grading queue. Exposes counts per status and the
 * age of the oldest pending submission — the live "is the backlog draining?"
 * probe used during load tests and the source of the load-test report numbers.
 */
const queue = Effect.gen(function* () {
  const repo = yield* SubmissionRepository
  return json(yield* repo.queueStats())
}).pipe(handleErrors)

export const metricsRouter = HttpRouter.empty.pipe(HttpRouter.get("/api/metrics/queue", queue))
