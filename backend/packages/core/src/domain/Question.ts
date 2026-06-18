import { Schema } from "effect"
import { Rubric } from "./Rubric"

/**
 * A single problem within an assignment. `rubric` is stored as JSONB and
 * returned already parsed by the Postgres driver. `order` is the position of
 * the question within its assignment (quoted in SQL since it is a keyword).
 */
export const Question = Schema.Struct({
  id: Schema.UUID,
  assignmentId: Schema.UUID,
  prompt: Schema.String,
  rubric: Rubric,
  order: Schema.Number,
  createdAt: Schema.DateFromSelf,
  updatedAt: Schema.DateFromSelf
})
export type Question = typeof Question.Type
