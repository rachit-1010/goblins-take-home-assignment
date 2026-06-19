import { SqlClient } from "@effect/sql"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

/**
 * Seeds and tears down load-test data. A "load test" is one assignment marked
 * `synthetic = true` (so the worker grades it with the mock, not the real model)
 * plus `students × questions` `not_started` submissions. Used by both the
 * HTTP load-test endpoints and the CLI scripts, so the bulk SQL lives in one place.
 */
export class LoadTestRepository extends Effect.Service<LoadTestRepository>()(
  "@goblins/core/LoadTestRepository",
  {
    effect: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient

      /**
       * Bulk-create a synthetic assignment with `questions` questions and
       * `students × questions` submissions, in two INSERT...SELECT statements over
       * generate_series (one round-trip each). Returns the new submission ids.
       */
      const seed = (students: number, questions: number) =>
        Effect.gen(function* () {
          const accessCode = `LT${randomUUID().slice(0, 8).toUpperCase()}`

          const assignmentRows = yield* sql<{ id: string }>`
            INSERT INTO assignment (teacher_name, access_code, title, published_at, synthetic)
            VALUES ('LoadTest', ${accessCode}, 'Load Test Assignment', now(), true)
            RETURNING id`
          const assignmentId = assignmentRows[0]!.id

          yield* sql`
            INSERT INTO question (assignment_id, prompt, rubric, "order")
            SELECT ${assignmentId}, 'Load test problem #' || gs, '[{"text":"correct","points":10}]'::jsonb, gs
            FROM generate_series(1, ${questions}) AS gs`

          const submissionRows = yield* sql<{ id: string }>`
            INSERT INTO submission (question_id, student_name, status)
            SELECT q.id, 'student_' || gs, 'not_started'
            FROM question q, generate_series(1, ${students}) AS gs
            WHERE q.assignment_id = ${assignmentId}
            RETURNING id`

          return {
            assignmentId,
            accessCode,
            submissionIds: submissionRows.map((row) => row.id)
          }
        })

      /** Remove all load-test data (cascades to questions + submissions). Returns the count removed. */
      const cleanup = () =>
        sql<{ id: string }>`DELETE FROM assignment WHERE teacher_name = 'LoadTest' RETURNING id`.pipe(
          Effect.map((rows) => rows.length)
        )

      return { seed, cleanup } as const
    })
  }
) {}
