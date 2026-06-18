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
      Config.withDefault("google/gemini-2.0-flash-001")
    )

    const mockPort = yield* Config.integer("MOCK_MODEL_PORT").pipe(Config.withDefault(4000))
    const mockUrl = yield* Config.string("MOCK_MODEL_URL").pipe(Config.withDefault("http://localhost:4000"))
    const mockLatencyP50Ms = yield* Config.integer("MOCK_LATENCY_P50_MS").pipe(Config.withDefault(900))
    const mockLatencyP95Ms = yield* Config.integer("MOCK_LATENCY_P95_MS").pipe(Config.withDefault(3000))
    const mockErrorRate = yield* Config.number("MOCK_ERROR_RATE").pipe(Config.withDefault(0.02))

    const workerConcurrency = yield* Config.integer("WORKER_CONCURRENCY").pipe(Config.withDefault(8))
    const workerPollIntervalMs = yield* Config.integer("WORKER_POLL_INTERVAL_MS").pipe(Config.withDefault(500))
    const workerBatchSize = yield* Config.integer("WORKER_BATCH_SIZE").pipe(Config.withDefault(10))
    const workerMaxAttempts = yield* Config.integer("WORKER_MAX_ATTEMPTS").pipe(Config.withDefault(3))

    return {
      api: { port: apiPort },
      grading: { model, timeoutMs: gradingTimeoutMs },
      openRouter: { baseUrl: openRouterBaseUrl, apiKey: openRouterApiKey, model: openRouterModel },
      mock: {
        port: mockPort,
        url: mockUrl,
        latencyP50Ms: mockLatencyP50Ms,
        latencyP95Ms: mockLatencyP95Ms,
        errorRate: mockErrorRate
      },
      worker: {
        concurrency: workerConcurrency,
        pollIntervalMs: workerPollIntervalMs,
        batchSize: workerBatchSize,
        maxAttempts: workerMaxAttempts
      }
    } as const
  })
}) {}
