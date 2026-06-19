import { SqlClient } from "@effect/sql"
import { Effect, Schema } from "effect"
import { Grade } from "../domain/Grade"
import { GradingJob } from "../domain/GradingJob"
import { Submission } from "../domain/Submission"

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
      const decodeSubmissions = Schema.decodeUnknown(Schema.Array(Submission))

      // Submission columns aliased to the camelCase domain shape. Qualified with
      // the `s` table alias (required because some queries join `question`, where
      // `id` would otherwise be ambiguous). Excludes the heavy `image` (bytea)
      // column, which only the claim query needs.
      const submissionColumns = sql`s.id, s.question_id AS "questionId", s.student_name AS "studentName",
        s.status, s.score, s.reasoning, s.confidence, s.teacher_score AS "teacherScore", s.error, s.attempts,
        s.created_at AS "createdAt", s.updated_at AS "updatedAt"`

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
                 q.prompt AS "prompt", q.rubric AS "rubric", a.synthetic AS "synthetic"
          FROM updated u
          JOIN question q ON q.id = u.question_id
          JOIN assignment a ON a.id = q.assignment_id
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

      /**
       * Enroll a student in an assignment: create a `not_started` submission for
       * each of its questions. Idempotent via the unique (question_id,
       * student_name) constraint, so re-joining is a no-op.
       */
      const enroll = (assignmentId: string, studentName: string) =>
        sql`
          INSERT INTO submission (question_id, student_name, status)
          SELECT id, ${studentName}, 'not_started' FROM question WHERE assignment_id = ${assignmentId}
          ON CONFLICT (question_id, student_name) DO NOTHING
        `

      /**
       * Record a student's submitted work and enqueue it for grading. Guarded:
       * only a `not_started` submission moves to `pending`, so re-submission is a
       * no-op. Returns the updated rows so the caller can detect that guard.
       */
      const submit = (submissionId: string, image: Uint8Array) =>
        sql<{ id: string }>`
          UPDATE submission
          SET status = 'pending', image = ${image}, updated_at = now()
          WHERE id = ${submissionId} AND status = 'not_started'
          RETURNING id
        `

      const findById = (submissionId: string) =>
        sql`SELECT ${submissionColumns} FROM submission s WHERE s.id = ${submissionId} LIMIT 1`.pipe(
          Effect.flatMap(decodeSubmissions),
          Effect.map((rows) => (rows.length > 0 ? rows[0]! : undefined))
        )

      /** All submissions for an assignment (joined via question), for the teacher report. */
      const listByAssignment = (assignmentId: string) =>
        sql`
          SELECT ${submissionColumns}
          FROM submission s
          JOIN question q ON q.id = s.question_id
          WHERE q.assignment_id = ${assignmentId}
        `.pipe(Effect.flatMap(decodeSubmissions))

      /** Distinct assignment ids a student has joined, for their home list. */
      const listAssignmentIdsByStudent = (studentName: string) =>
        sql<{ assignmentId: string }>`
          SELECT DISTINCT q.assignment_id AS "assignmentId"
          FROM submission s
          JOIN question q ON q.id = s.question_id
          WHERE s.student_name = ${studentName}
        `.pipe(Effect.map((rows) => rows.map((row) => row.assignmentId)))

      /** Teacher manual override; null score clears the override. */
      const setTeacherScore = (submissionId: string, teacherScore: number | null) =>
        sql<{ id: string }>`
          UPDATE submission
          SET teacher_score = ${teacherScore}, updated_at = now()
          WHERE id = ${submissionId}
          RETURNING id
        `

      /**
       * Reaper: rescue submissions stuck in `grading` longer than staleSeconds
       * (a worker likely died mid-call). Requeue if attempts remain, otherwise
       * fail. Returns how many rows were reaped. See docs/adr/0002.
       */
      const reapStale = (staleSeconds: number, maxAttempts: number) =>
        sql<{ id: string }>`
          UPDATE submission
          SET status = CASE WHEN attempts >= ${maxAttempts} THEN 'failed' ELSE 'pending' END,
              error = CASE WHEN attempts >= ${maxAttempts} THEN 'grading timed out' ELSE error END,
              updated_at = now()
          WHERE status = 'grading' AND updated_at < now() - make_interval(secs => ${staleSeconds})
          RETURNING id
        `.pipe(Effect.map((rows) => rows.length))

      /** A snapshot of the queue for observability: counts per status + backlog age. */
      const queueStats = () =>
        sql<{
          notStarted: number
          pending: number
          grading: number
          graded: number
          failed: number
          oldestPendingAgeMs: number
        }>`
          SELECT
            count(*) FILTER (WHERE status = 'not_started')::int AS "notStarted",
            count(*) FILTER (WHERE status = 'pending')::int AS "pending",
            count(*) FILTER (WHERE status = 'grading')::int AS "grading",
            count(*) FILTER (WHERE status = 'graded')::int AS "graded",
            count(*) FILTER (WHERE status = 'failed')::int AS "failed",
            COALESCE(EXTRACT(EPOCH FROM (now() - min(created_at) FILTER (WHERE status = 'pending'))) * 1000, 0)::int
              AS "oldestPendingAgeMs"
          FROM submission
        `.pipe(
          Effect.map((rows) => rows[0] ?? {
            notStarted: 0,
            pending: 0,
            grading: 0,
            graded: 0,
            failed: 0,
            oldestPendingAgeMs: 0
          })
        )

      return {
        claimPending,
        markGraded,
        markFailed,
        requeue,
        enroll,
        submit,
        findById,
        listByAssignment,
        listAssignmentIdsByStudent,
        setTeacherScore,
        reapStale,
        queueStats
      } as const
    })
  }
) {}
