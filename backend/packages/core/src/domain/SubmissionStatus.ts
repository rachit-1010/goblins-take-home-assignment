import { Schema } from "effect"

/**
 * The lifecycle state of a single student submission, which doubles as the
 * queue state for the grading pipeline (see docs/adr/0002).
 *
 * - not_started: student enrolled but hasn't submitted this question yet.
 * - pending:     submitted, sitting in the queue, not yet claimed by a worker.
 * - grading:     claimed by a worker and actively being graded (in-flight).
 * - graded:      model returned; score/reasoning/confidence populated.
 * - failed:      grading exhausted its retries; error populated.
 */
export const SubmissionStatus = Schema.Literal(
  "not_started",
  "pending",
  "grading",
  "graded",
  "failed"
)

export type SubmissionStatus = typeof SubmissionStatus.Type
