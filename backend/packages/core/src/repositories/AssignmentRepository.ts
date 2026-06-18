import { SqlClient } from "@effect/sql"
import { Effect, Schema } from "effect"
import { Assignment } from "../domain/Assignment"

/**
 * Data-access layer for assignments. Snake_case columns are aliased to the
 * camelCase domain shape in SELECTs so callers receive decoded `Assignment`
 * values directly.
 */
export class AssignmentRepository extends Effect.Service<AssignmentRepository>()(
  "@goblins/core/AssignmentRepository",
  {
    effect: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const decode = Schema.decodeUnknown(Schema.Array(Assignment))

      const columns = sql`id, teacher_name AS "teacherName", access_code AS "accessCode", title,
        published_at AS "publishedAt", created_at AS "createdAt", updated_at AS "updatedAt"`

      const createAssignment = (input: { teacherName: string; accessCode: string; title: string }) =>
        sql`
          INSERT INTO assignment (teacher_name, access_code, title)
          VALUES (${input.teacherName}, ${input.accessCode}, ${input.title})
          RETURNING ${columns}
        `.pipe(Effect.flatMap(decode), Effect.flatMap(headOrDie))

      const listByTeacher = (teacherName: string) =>
        sql`SELECT ${columns} FROM assignment WHERE teacher_name = ${teacherName} ORDER BY created_at DESC`.pipe(
          Effect.flatMap(decode)
        )

      const findById = (id: string) =>
        sql`SELECT ${columns} FROM assignment WHERE id = ${id} LIMIT 1`.pipe(
          Effect.flatMap(decode),
          Effect.map((rows) => (rows.length > 0 ? rows[0]! : undefined))
        )

      const findByAccessCode = (accessCode: string) =>
        sql`SELECT ${columns} FROM assignment WHERE access_code = ${accessCode} LIMIT 1`.pipe(
          Effect.flatMap(decode),
          Effect.map((rows) => (rows.length > 0 ? rows[0]! : undefined))
        )

      const publish = (id: string) =>
        sql`UPDATE assignment SET published_at = now(), updated_at = now() WHERE id = ${id}`

      return { createAssignment, listByTeacher, findById, findByAccessCode, publish } as const
    })
  }
) {}

/** Edge case: an INSERT...RETURNING must yield exactly one row; otherwise it is a bug. */
const headOrDie = (rows: ReadonlyArray<Assignment>) =>
  rows.length > 0 ? Effect.succeed(rows[0]!) : Effect.dieMessage("expected one assignment row")
