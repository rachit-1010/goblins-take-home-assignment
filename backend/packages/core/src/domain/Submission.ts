import { Schema } from "effect"
import { SubmissionStatus } from "./SubmissionStatus"

/**
 * A student's submission for one question. The grading result is unwrapped into
 * flat columns (score/reasoning/confidence) rather than a JSON blob.
 *
 * `teacherScore` is the manual override: null means "not overridden", and the
 * effective grade is coalesce(teacherScore, score). The large `image` (bytea)
 * column is deliberately excluded here — see ImageBytes / GradingJob for the
 * shapes that carry it, so we never haul image bytes around by accident.
 */
export const Submission = Schema.Struct({
  id: Schema.UUID,
  questionId: Schema.UUID,
  studentName: Schema.String,
  status: SubmissionStatus,
  score: Schema.NullOr(Schema.Number),
  reasoning: Schema.NullOr(Schema.String),
  confidence: Schema.NullOr(Schema.Number),
  teacherScore: Schema.NullOr(Schema.Number),
  error: Schema.NullOr(Schema.String),
  attempts: Schema.Number,
  createdAt: Schema.DateFromSelf,
  updatedAt: Schema.DateFromSelf
})
export type Submission = typeof Submission.Type
