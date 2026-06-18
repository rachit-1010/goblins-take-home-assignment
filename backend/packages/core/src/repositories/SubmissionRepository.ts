import { SqlClient } from "@effect/sql"
import { Effect, Schema } from "effect"
import { Grade } from "../domain/Grade"
import { GradingJob } from "../domain/GradingJob"

/**
 * Data-access layer for the submission queue. This is the only place that knows
 * how grading work is claimed and how results are written back; the worker and
 * API depend on these methods, never on raw SQL.
 */
export class SubmissionRepository extends Effect.Service<SubmissionRepository>()(
  "@goblins/core/SubmissionRepository",
  {
    effect: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const decodeJobs = Schema.decodeUnknown(Schema.Array(GradingJob))

      /**
       * Atomically claim up to `limit` pending submissions for this worker.
       *
       * `FOR UPDATE SKIP LOCKED` lets concurrent workers grab disjoint rows
       * without blocking each other (docs/adr/0002). In one statement we: lock
       * the oldest pending rows, flip them to `grading`, bump `attempts`, and
       * join the question to return the prompt + rubric + image the worker
       * needs. Returns an empty array when the queue is empty.
       */
      const claimPending = (limit: number) =>
        sql`
          WITH claimed AS (
            SELECT id FROM submission
            WHERE status = 'pending'
            ORDER BY created_at
            FOR UPDATE SKIP LOCKED
            LIMIT ${limit}
          ),
          updated AS (
            UPDATE submission s
            SET status = 'grading', attempts = s.attempts + 1, updated_at = now()
            WHERE s.id IN (SELECT id FROM claimed)
            RETURNING s.id, s.question_id, s.image, s.attempts
          )
          SELECT u.id AS "submissionId", u.attempts AS "attempts", u.image AS "image",
                 q.prompt AS "prompt", q.rubric AS "rubric"
          FROM updated u
          JOIN question q ON q.id = u.question_id
        `.pipe(Effect.flatMap(decodeJobs))

      /** Record a successful grade and move the submission to `graded`. */
      const markGraded = (submissionId: string, grade: Grade) =>
        sql`
          UPDATE submission
          SET status = 'graded', score = ${grade.score}, reasoning = ${grade.reasoning},
              confidence = ${grade.confidence}, error = NULL, updated_at = now()
          WHERE id = ${submissionId}
        `

      /** Give up on a submission after retries are exhausted. */
      const markFailed = (submissionId: string, error: string) =>
        sql`
          UPDATE submission
          SET status = 'failed', error = ${error}, updated_at = now()
          WHERE id = ${submissionId}
        `

      /**
       * Return a submission to the queue for another attempt (used after a
       * retryable failure, and by the future reaper for stale `grading` rows).
       */
      const requeue = (submissionId: string) =>
        sql`
          UPDATE submission
          SET status = 'pending', updated_at = now()
          WHERE id = ${submissionId}
        `

      return { claimPending, markGraded, markFailed, requeue } as const
    })
  }
) {}
