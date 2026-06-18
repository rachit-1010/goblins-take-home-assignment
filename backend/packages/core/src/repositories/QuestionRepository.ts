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

      return { createQuestion, listByAssignment } as const
    })
  }
) {}
