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

/**
 * The single seam between the grading pipeline and "the model". The worker
 * depends only on this tag; whether it is backed by the real OpenRouter API or
 * the mock service is a layer choice driven by config (see docs/adr/0003).
 */
export class ModelClient extends Context.Tag("@goblins/core/ModelClient")<
  ModelClient,
  {
    readonly grade: (request: GradeRequest) => Effect.Effect<Grade, ModelError>
  }
>() {}
