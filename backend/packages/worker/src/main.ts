import { NodeHttpClient, NodeRuntime } from "@effect/platform-node"
import {
  AppConfig,
  DatabaseLive,
  MockModelClient,
  MockModelClientLive,
  ModelClient,
  ModelClientLive,
  SubmissionRepository
} from "@goblins/core"
import { Duration, Effect, Layer, Schedule } from "effect"

/**
 * Grading worker: claims pending submissions from the Postgres queue and grades
 * them by calling the model client, with bounded concurrency (docs/adr/0002).
 *
 * Reliability:
 *  - transient model failures (429/5xx) are retried in-process with exponential
 *    backoff + jitter; only after retries are exhausted is the submission failed;
 *  - a separate reaper loop recovers rows stuck in `grading` if a worker dies.
 */

// One poll: claim a batch and grade the jobs concurrently. Returns the number
// claimed so the loop knows whether to back off.
const pollOnce = Effect.gen(function* () {
  const config = yield* AppConfig
  const repo = yield* SubmissionRepository
  const model = yield* ModelClient
  const mockModel = yield* MockModelClient

  // Backoff schedule for a single grading attempt: exponential + jitter, capped
  // at maxRetries. grade() only fails with ModelError, so this retries exactly
  // the transient model failures the mock injects.
  const retrySchedule = Schedule.exponential(Duration.millis(config.worker.retryBaseMs)).pipe(
    Schedule.jittered,
    Schedule.intersect(Schedule.recurs(config.worker.maxRetries))
  )

  const jobs = yield* repo.claimPending(config.worker.batchSize)

  yield* Effect.forEach(
    jobs,
    (job) =>
      // Synthetic (load-test) submissions grade against the mock for $0; real
      // submissions use the configured model. Routing is per-job, so a load
      // test can run on the live instance without touching real grading.
      (job.synthetic ? mockModel : model)
        .grade({ prompt: job.prompt, rubric: job.rubric, image: job.image })
        .pipe(
        Effect.retry(retrySchedule),
        Effect.flatMap((grade) => repo.markGraded(job.submissionId, grade)),
        // Retries exhausted -> terminal failure. (Crash recovery is the reaper's
        // job, not this path.) A DB error (SqlError) propagates to the loop.
        Effect.catchTag("ModelError", (error) => repo.markFailed(job.submissionId, error.reason)),
        Effect.asVoid
      ),
    { concurrency: config.worker.concurrency, discard: true }
  )

  return jobs.length
})

// Edge case: when the queue is empty, sleep before polling again so an idle
// worker doesn't hot-loop the database. Transient errors are logged, not fatal.
const pollLoop = Effect.gen(function* () {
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

// Periodically rescue rows stuck in `grading` (worker crash mid-call).
const reaperLoop = Effect.gen(function* () {
  const config = yield* AppConfig
  const repo = yield* SubmissionRepository
  const staleSeconds = config.worker.gradingStaleMs / 1000
  yield* Effect.forever(
    repo.reapStale(staleSeconds, config.worker.maxAttempts).pipe(
      Effect.flatMap((reaped) =>
        reaped > 0 ? Effect.logWarning(`reaper: recovered ${reaped} stale grading row(s)`) : Effect.void
      ),
      Effect.catchAll((error) => Effect.logError("reaper failed", error)),
      Effect.zipRight(Effect.sleep(Duration.millis(config.worker.reaperIntervalMs)))
    )
  )
})

const MainLive = Layer.mergeAll(
  SubmissionRepository.Default,
  ModelClientLive,
  MockModelClientLive,
  AppConfig.Default
).pipe(Layer.provide(DatabaseLive), Layer.provide(NodeHttpClient.layer))

// Run the poll loop and the reaper concurrently for the life of the process.
const program = Effect.all([pollLoop, reaperLoop], { concurrency: "unbounded", discard: true })

NodeRuntime.runMain(program.pipe(Effect.provide(MainLive)))
