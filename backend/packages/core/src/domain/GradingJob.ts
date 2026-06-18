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
  image: Schema.Uint8ArrayFromSelf
})
export type GradingJob = typeof GradingJob.Type
