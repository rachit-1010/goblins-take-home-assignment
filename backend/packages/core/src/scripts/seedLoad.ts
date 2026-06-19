import { NodeRuntime } from "@effect/platform-node"
import { SqlClient } from "@effect/sql"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"
import * as Fs from "node:fs"
import * as Path from "node:path"
import { fileURLToPath } from "node:url"
import { DatabaseLive } from "../db/Database"

/**
 * Load-test seeding (NOT app logic): bulk-create one published assignment with
 * QUESTIONS questions and STUDENTS × QUESTIONS `not_started` submissions, then
 * write their ids to load-test/submissions.json for the k6 script to drive.
 *
 * Uses a single INSERT...SELECT over generate_series so seeding thousands of
 * submissions is one round-trip. Scale via the STUDENTS / QUESTIONS env vars.
 */

const studentsCount = Number(process.env.STUDENTS ?? 200)
const questionsCount = Number(process.env.QUESTIONS ?? 3)

// .../backend/packages/core/src/scripts -> repo root -> load-test/
const outPath = Path.join(
  Path.dirname(fileURLToPath(import.meta.url)),
  "../../../../../load-test/submissions.json"
)

const program = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const accessCode = `LT${randomUUID().slice(0, 8).toUpperCase()}`

  const assignmentRows = yield* sql<{ id: string }>`
    INSERT INTO assignment (teacher_name, access_code, title, published_at, synthetic)
    VALUES ('LoadTest', ${accessCode}, 'Load Test Assignment', now(), true)
    RETURNING id`
  const assignmentId = assignmentRows[0]!.id

  yield* sql`
    INSERT INTO question (assignment_id, prompt, rubric, "order")
    SELECT ${assignmentId}, 'Load test problem #' || gs, '[{"text":"correct","points":10}]'::jsonb, gs
    FROM generate_series(1, ${questionsCount}) AS gs`

  const submissionRows = yield* sql<{ id: string }>`
    INSERT INTO submission (question_id, student_name, status)
    SELECT q.id, 'student_' || gs, 'not_started'
    FROM question q, generate_series(1, ${studentsCount}) AS gs
    WHERE q.assignment_id = ${assignmentId}
    RETURNING id`

  const submissionIds = submissionRows.map((row) => row.id)

  Fs.mkdirSync(Path.dirname(outPath), { recursive: true })
  Fs.writeFileSync(
    outPath,
    JSON.stringify(
      { assignmentId, accessCode, students: studentsCount, questions: questionsCount, submissionIds },
      null,
      2
    )
  )

  yield* Effect.logInfo(
    `Seeded assignment ${assignmentId} (${accessCode}): ${submissionIds.length} submissions -> ${outPath}`
  )
})

NodeRuntime.runMain(program.pipe(Effect.provide(DatabaseLive)))
