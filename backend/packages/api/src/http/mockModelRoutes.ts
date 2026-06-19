import { HttpRouter } from "@effect/platform"
import { AppConfig } from "@goblins/core"
import { Duration, Effect, Random } from "effect"
import { json } from "./responses"

/**
 * Mock grading model, folded into the API (no separate service) to keep the
 * deployment to one backend container. Used ONLY by load testing: the worker
 * routes `synthetic` submissions here instead of the real model (see ADR 0004).
 * Imitates a real call — latency + occasional 429/5xx — so the pipeline can be
 * load-tested for $0. Effect.sleep is fiber-based, so many concurrent mock
 * calls don't block the event loop.
 */

// Lognormal latency fitted so median = p50 and 95th percentile = p95.
const sampleLatencyMs = (p50: number, p95: number) =>
  Effect.gen(function* () {
    const mu = Math.log(p50)
    const sigma = Math.max(0, (Math.log(p95) - Math.log(p50)) / 1.645)
    const u1 = yield* Random.next
    const u2 = yield* Random.next
    const z = Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2)
    return Math.max(1, Math.round(Math.exp(mu + sigma * z)))
  })

const sampleGrade = Effect.gen(function* () {
  const score = yield* Random.nextIntBetween(0, 11)
  const confidence = yield* Random.nextRange(0.6, 0.99)
  return {
    score,
    reasoning: "Mock grade generated for load testing; no real evaluation performed.",
    confidence: Math.round(confidence * 100) / 100
  }
})

// OpenAI-compatible chat-completions endpoint. Edge case: with probability
// errorRate it returns 5xx/429 so the worker's retry path is exercised.
const completions = Effect.gen(function* () {
  const config = yield* AppConfig
  const latency = yield* sampleLatencyMs(config.mock.latencyP50Ms, config.mock.latencyP95Ms)
  yield* Effect.sleep(Duration.millis(latency))

  const roll = yield* Random.next
  if (roll < config.mock.errorRate) {
    const status = roll < config.mock.errorRate / 2 ? 500 : 429
    return json({ error: `mock model error ${status}` }, status)
  }

  const grade = yield* sampleGrade
  return json({
    id: "mock-cmpl",
    object: "chat.completion",
    model: "mock",
    choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(grade) }, finish_reason: "stop" }]
  })
})

export const mockModelRouter = HttpRouter.empty.pipe(
  HttpRouter.post("/v1/chat/completions", completions)
)
