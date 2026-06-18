import { Schema } from "effect"

/**
 * The structured result of grading one submission. This is exactly what the
 * model client must return and what gets unwrapped into submission columns.
 *
 * `confidence` (0..1) is the model's self-reported certainty. It is NOT
 * calibrated and is used only as a triage signal to flag low-confidence grades
 * for teacher review — never as ground truth (see docs/adr/0003, product.md).
 */
export const Grade = Schema.Struct({
  score: Schema.Number,
  reasoning: Schema.String,
  confidence: Schema.Number
})
export type Grade = typeof Grade.Type
