import { Context, Data, Effect } from "effect"
import type { Grade } from "../domain/Grade"
import type { Rubric } from "../domain/Rubric"

/**
 * The inputs needed to grade one submission: the question prompt, its rubric,
 * and the student's handwritten work as PNG bytes.
 */
export interface GradeRequest {
  readonly prompt: string
  readonly rubric: Rubric
  readonly image: Uint8Array
}

/**
 * A grading model failure. `status` carries the upstream HTTP status when the
 * failure was a non-2xx response (e.g. 429), so the worker can decide whether
 * to retry.
 */
export class ModelError extends Data.TaggedError("ModelError")<{
  readonly reason: string
  readonly status?: number
}> {}

/** The capability both the real and mock model clients implement. */
export interface ModelClientService {
  readonly grade: (request: GradeRequest) => Effect.Effect<Grade, ModelError>
}

/**
 * The seam between the grading pipeline and "the model". `ModelClient` is the
 * configured client (real OpenRouter in prod, or mock when GRADING_MODEL=mock).
 * `MockModelClient` is always the mock, so the worker can route synthetic
 * (load-test) submissions to it per-job — testing the live instance for $0
 * without changing config (see docs/adr/0003).
 */
export class ModelClient extends Context.Tag("@goblins/core/ModelClient")<
  ModelClient,
  ModelClientService
>() {}

export class MockModelClient extends Context.Tag("@goblins/core/MockModelClient")<
  MockModelClient,
  ModelClientService
>() {}
