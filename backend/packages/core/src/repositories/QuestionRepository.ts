import { SqlClient } from "@effect/sql"
import { Effect, Schema } from "effect"
import { Question } from "../domain/Question"
import type { Rubric } from "../domain/Rubric"

/**
 * Data-access layer for questions. The rubric is stored as JSONB; on write we
 * serialise it and cast text -> jsonb, and on read the driver returns it already
 * parsed, so it decodes straight into the domain shape.
 */
export class QuestionRepository extends Effect.Service<QuestionRepository>()(
  "@goblins/core/QuestionRepository",
  {
    effect: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const decode = Schema.decodeUnknown(Schema.Array(Question))

      const columns = sql`id, assignment_id AS "assignmentId", prompt, rubric, "order",
        created_at AS "createdAt", updated_at AS "updatedAt"`

      const createQuestion = (input: {
        assignmentId: string
        prompt: string
        rubric: Rubric
        order: number
      }) =>
        sql`
          INSERT INTO question (assignment_id, prompt, rubric, "order")
          VALUES (${input.assignmentId}, ${input.prompt}, ${JSON.stringify(input.rubric)}::jsonb, ${input.order})
          RETURNING ${columns}
        `.pipe(
          Effect.flatMap(decode),
          Effect.flatMap((rows) =>
            rows.length > 0 ? Effect.succeed(rows[0]!) : Effect.dieMessage("expected one question row")
          )
        )

      const listByAssignment = (assignmentId: string) =>
        sql`SELECT ${columns} FROM question WHERE assignment_id = ${assignmentId} ORDER BY "order" ASC`.pipe(
          Effect.flatMap(decode)
        )

      const findById = (id: string) =>
        sql`SELECT ${columns} FROM question WHERE id = ${id} LIMIT 1`.pipe(
          Effect.flatMap(decode),
          Effect.map((rows) => (rows.length > 0 ? rows[0]! : undefined))
        )

      const countByAssignment = (assignmentId: string) =>
        sql<{ count: number }>`SELECT count(*)::int AS "count" FROM question WHERE assignment_id = ${assignmentId}`.pipe(
          Effect.map((rows) => rows[0]?.count ?? 0)
        )

      /** Save a generated/edited rubric onto a question. */
      const updateRubric = (id: string, rubric: Rubric) =>
        sql<{ id: string }>`
          UPDATE question SET rubric = ${JSON.stringify(rubric)}::jsonb, updated_at = now()
          WHERE id = ${id} RETURNING id
        `

      /** Teacher edit of a question's prompt and rubric (before publish). */
      const update = (id: string, prompt: string, rubric: Rubric) =>
        sql<{ id: string }>`
          UPDATE question SET prompt = ${prompt}, rubric = ${JSON.stringify(rubric)}::jsonb, updated_at = now()
          WHERE id = ${id} RETURNING id
        `

      return { createQuestion, listByAssignment, findById, countByAssignment, updateRubric, update } as const
    })
  }
) {}
