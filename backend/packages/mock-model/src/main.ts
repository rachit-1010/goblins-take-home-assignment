import { HttpRouter, HttpServer, HttpServerResponse } from "@effect/platform"
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { AppConfig } from "@goblins/core"
import { Duration, Effect, Layer, Random } from "effect"
import { createServer } from "node:http"

/**
 * Mock model service: a stand-in for the real grading model so the pipeline can
 * be load-tested for $0 and repeatedly (see docs/adr/0003, infra.md §5). It
 * mimics the OpenAI chat-completions API so the worker's HTTP path is identical
 * to production; it ignores the request body and instead simulates the cost of
 * a real call — latency and occasional failures.
 */

/**
 * Sample a latency (ms) from a lognormal distribution fitted so the median is
 * p50 and the 95th percentile is p95 — a realistic, right-skewed model-latency
 * shape. z is drawn via Box-Muller from two uniforms.
 */
const sampleLatencyMs = (p50: number, p95: number) =>
  Effect.gen(function* () {
    const mu = Math.log(p50)
    const sigma = Math.max(0, (Math.log(p95) - Math.log(p50)) / 1.645)
    const u1 = yield* Random.next
    const u2 = yield* Random.next
    const z = Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2)
    return Math.max(1, Math.round(Math.exp(mu + sigma * z)))
  })

// A plausible grade payload. Values are random; the mock never reads the image.
const sampleGrade = Effect.gen(function* () {
  const score = yield* Random.nextIntBetween(0, 11)
  const confidence = yield* Random.nextRange(0.6, 0.99)
  return {
    score,
    reasoning: "Mock grade generated for load testing; no real evaluation performed.",
    confidence: Math.round(confidence * 100) / 100
  }
})

/**
 * Grading endpoint. Edge case: with probability `errorRate` it returns a 5xx/429
 * instead of a grade, so the worker's retry/backoff path is exercised under load.
 */
const completionsHandler = Effect.gen(function* () {
  const config = yield* AppConfig

  const latency = yield* sampleLatencyMs(config.mock.latencyP50Ms, config.mock.latencyP95Ms)
  yield* Effect.sleep(Duration.millis(latency))

  const roll = yield* Random.next
  if (roll < config.mock.errorRate) {
    const status = roll < config.mock.errorRate / 2 ? 500 : 429
    return HttpServerResponse.text(`mock model error ${status}`, { status })
  }

  const grade = yield* sampleGrade
  return yield* HttpServerResponse.json({
    id: "mock-cmpl",
    object: "chat.completion",
    model: "mock",
    choices: [
      { index: 0, message: { role: "assistant", content: JSON.stringify(grade) }, finish_reason: "stop" }
    ]
  })
})

const router = HttpRouter.empty.pipe(
  HttpRouter.get("/health", Effect.succeed(HttpServerResponse.text("ok"))),
  HttpRouter.post("/v1/chat/completions", completionsHandler)
)

// The listen port is config-driven, so the server layer is built inside an effect.
const ServerLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const config = yield* AppConfig
    return NodeHttpServer.layer(() => createServer(), { port: config.mock.port })
  })
).pipe(Layer.provide(AppConfig.Default))

const HttpLive = HttpServer.serve(router).pipe(
  HttpServer.withLogAddress,
  Layer.provide(ServerLive),
  Layer.provide(AppConfig.Default)
)

NodeRuntime.runMain(Layer.launch(HttpLive))
