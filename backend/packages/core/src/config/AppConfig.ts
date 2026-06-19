import { Config, Effect, Redacted } from "effect"

/**
 * Strongly-typed application configuration, read once from the environment.
 *
 * Single responsibility: turn raw environment variables into a validated,
 * grouped config object that every service reads from. Centralising this keeps
 * env-var names out of business logic and gives one place to document defaults.
 */

// `GRADING_MODEL` selects which model client the worker uses. We map any value
// other than the literal "openrouter" to "mock" so a missing/typo'd value fails
// safe to the free mock path rather than silently spending the real budget.
const gradingModel = Config.string("GRADING_MODEL").pipe(
  Config.withDefault("mock"),
  Config.map((value): "mock" | "openrouter" => (value === "openrouter" ? "openrouter" : "mock"))
)

export class AppConfig extends Effect.Service<AppConfig>()("@goblins/core/AppConfig", {
  effect: Effect.gen(function* () {
    const apiPort = yield* Config.integer("API_PORT").pipe(Config.withDefault(3000))

    const model = yield* gradingModel
    const gradingTimeoutMs = yield* Config.integer("GRADING_TIMEOUT_MS").pipe(Config.withDefault(30_000))

    const openRouterBaseUrl = yield* Config.string("OPENROUTER_BASE_URL").pipe(
      Config.withDefault("https://openrouter.ai/api/v1")
    )
    // Redacted so the key never lands in logs or error messages.
    const openRouterApiKey = yield* Config.redacted("OPENROUTER_API_KEY").pipe(
      Config.withDefault(Redacted.make(""))
    )
    const openRouterModel = yield* Config.string("OPENROUTER_MODEL").pipe(
      Config.withDefault("google/gemini-2.5-flash")
    )

    // The mock grader is served by the API itself (see ADR 0004), so this URL
    // points at the API. In Coolify it's the API's internal hostname.
    const mockUrl = yield* Config.string("MOCK_MODEL_URL").pipe(Config.withDefault("http://localhost:3000"))
    const mockLatencyP50Ms = yield* Config.integer("MOCK_LATENCY_P50_MS").pipe(Config.withDefault(900))
    const mockLatencyP95Ms = yield* Config.integer("MOCK_LATENCY_P95_MS").pipe(Config.withDefault(3000))
    const mockErrorRate = yield* Config.number("MOCK_ERROR_RATE").pipe(Config.withDefault(0.02))

    const workerConcurrency = yield* Config.integer("WORKER_CONCURRENCY").pipe(Config.withDefault(8))
    const workerPollIntervalMs = yield* Config.integer("WORKER_POLL_INTERVAL_MS").pipe(Config.withDefault(500))
    const workerBatchSize = yield* Config.integer("WORKER_BATCH_SIZE").pipe(Config.withDefault(10))
    const workerMaxAttempts = yield* Config.integer("WORKER_MAX_ATTEMPTS").pipe(Config.withDefault(3))
    // In-process retry of a model call before the submission is failed/requeued.
    const workerMaxRetries = yield* Config.integer("WORKER_MAX_RETRIES").pipe(Config.withDefault(4))
    const workerRetryBaseMs = yield* Config.integer("WORKER_RETRY_BASE_MS").pipe(Config.withDefault(200))
    // Reaper: recover rows stuck in `grading` (e.g. a worker crashed mid-call).
    const reaperIntervalMs = yield* Config.integer("REAPER_INTERVAL_MS").pipe(Config.withDefault(15_000))
    const gradingStaleMs = yield* Config.integer("GRADING_STALE_MS").pipe(Config.withDefault(60_000))

    return {
      api: { port: apiPort },
      grading: { model, timeoutMs: gradingTimeoutMs },
      openRouter: { baseUrl: openRouterBaseUrl, apiKey: openRouterApiKey, model: openRouterModel },
      mock: {
        url: mockUrl,
        latencyP50Ms: mockLatencyP50Ms,
        latencyP95Ms: mockLatencyP95Ms,
        errorRate: mockErrorRate
      },
      worker: {
        concurrency: workerConcurrency,
        pollIntervalMs: workerPollIntervalMs,
        batchSize: workerBatchSize,
        maxAttempts: workerMaxAttempts,
        maxRetries: workerMaxRetries,
        retryBaseMs: workerRetryBaseMs,
        reaperIntervalMs,
        gradingStaleMs
      }
    } as const
  })
}) {}
