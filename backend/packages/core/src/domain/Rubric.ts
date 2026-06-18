import { Schema } from "effect"

/**
 * A single grading criterion: a description of what to look for and the points
 * it is worth. A question's rubric is an array of these, stored as JSONB.
 */
export const RubricCriterion = Schema.Struct({
  text: Schema.String,
  points: Schema.Number
})
export type RubricCriterion = typeof RubricCriterion.Type

/**
 * The full rubric for one question. The model grades a submission against all
 * criteria and returns a single total score out of the summed points.
 */
export const Rubric = Schema.Array(RubricCriterion)
export type Rubric = typeof Rubric.Type
