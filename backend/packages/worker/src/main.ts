import { NodeHttpClient, NodeRuntime } from "@effect/platform-node"
import {
  AppConfig,
  DatabaseLive,
  ModelClient,
  ModelClientLive,
  SubmissionRepository
} from "@goblins/core"
import { Duration, Effect, Layer } from "effect"

/**
 * Grading worker: claims pending submissions from the Postgres queue and grades
 * them by calling the model client, with bounded concurrency (docs/adr/0002).
 *
 * This is the pipeline skeleton. The full retry/backoff policy and the reaper
 * for stale `grading` rows are deferred to the next step; for now a failed grade
 * is either requeued (attempts remaining) or marked failed (attempts exhausted).
 */

// One poll: claim a batch and grade the jobs concurrently. Returns the number
// claimed so the loop knows whether to back off.
const pollOnce = Effect.gen(function* () {
  const config = yield* AppConfig
  const repo = yield* SubmissionRepository
  const model = yield* ModelClient

  const jobs = yield* repo.claimPending(config.worker.batchSize)

  yield* Effect.forEach(
    jobs,
    (job) =>
      model.grade({ prompt: job.prompt, rubric: job.rubric, image: job.image }).pipe(
        Effect.flatMap((grade) => repo.markGraded(job.submissionId, grade)),
        // Only a grading (model) failure drives retry/fail. `attempts` was
        // already incremented by the claim: exhausted -> fail; otherwise return
        // it to the queue. A DB error (SqlError) is left to propagate so the
        // loop logs it rather than mistaking it for a bad submission.
        Effect.catchTag("ModelError", (error) =>
          job.attempts >= config.worker.maxAttempts
            ? repo.markFailed(job.submissionId, error.reason)
            : repo.requeue(job.submissionId)
        ),
        Effect.asVoid
      ),
    { concurrency: config.worker.concurrency, discard: true }
  )

  return jobs.length
})

// Edge case: when the queue is empty, sleep before polling again so an idle
// worker doesn't hot-loop the database. Transient errors are logged, not fatal.
const loop = Effect.gen(function* () {
  const config = yield* AppConfig
  yield* Effect.logInfo("Grading worker started")
  yield* Effect.forever(
    pollOnce.pipe(
      Effect.flatMap((claimed) =>
        claimed === 0 ? Effect.sleep(Duration.millis(config.worker.pollIntervalMs)) : Effect.void
      ),
      Effect.catchAll((error) =>
        Effect.logError("poll failed", error).pipe(
          Effect.zipRight(Effect.sleep(Duration.millis(config.worker.pollIntervalMs)))
        )
      )
    )
  )
})

const MainLive = Layer.mergeAll(SubmissionRepository.Default, ModelClientLive, AppConfig.Default).pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(NodeHttpClient.layer)
)

NodeRuntime.runMain(loop.pipe(Effect.provide(MainLive)))
