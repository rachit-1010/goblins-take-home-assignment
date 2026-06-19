import { Schema } from "effect"
import { Rubric } from "./Rubric"

/**
 * Everything a worker needs to grade one claimed submission, produced by the
 * queue-claim query (submission joined to its question). Kept separate from
 * `Submission` because this is the only shape that carries the heavy image
 * bytes — so image bytes only travel when grading actually needs them.
 */
export const GradingJob = Schema.Struct({
  submissionId: Schema.UUID,
  attempts: Schema.Number,
  prompt: Schema.String,
  rubric: Rubric,
  image: Schema.Uint8ArrayFromSelf,
  // True when this submission belongs to a load-test (synthetic) assignment, so
  // the worker grades it with the mock model instead of the real one.
  synthetic: Schema.Boolean
})
export type GradingJob = typeof GradingJob.Type
