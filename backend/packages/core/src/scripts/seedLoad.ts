import { NodeRuntime } from "@effect/platform-node"
import { Effect, Layer } from "effect"
import * as Fs from "node:fs"
import * as Path from "node:path"
import { fileURLToPath } from "node:url"
import { DatabaseLive } from "../db/Database"
import { LoadTestRepository } from "../repositories/LoadTestRepository"

/**
 * CLI load-test seeding: bulk-create a synthetic assignment + STUDENTS × QUESTIONS
 * submissions (via LoadTestRepository) and write their ids to
 * load-test/submissions.json. The same logic is also exposed over HTTP
 * (/api/loadtest/seed) so the load test can run with no DB credentials.
 */
const students = Number(process.env.STUDENTS ?? 200)
const questions = Number(process.env.QUESTIONS ?? 3)

// .../backend/packages/core/src/scripts -> repo root -> load-test/
const outPath = Path.join(
  Path.dirname(fileURLToPath(import.meta.url)),
  "../../../../../load-test/submissions.json"
)

const program = Effect.gen(function* () {
  const repo = yield* LoadTestRepository
  const result = yield* repo.seed(students, questions)
  Fs.mkdirSync(Path.dirname(outPath), { recursive: true })
  Fs.writeFileSync(outPath, JSON.stringify(result, null, 2))
  yield* Effect.logInfo(
    `Seeded assignment ${result.assignmentId} (${result.accessCode}): ${result.submissionIds.length} submissions -> ${outPath}`
  )
})

NodeRuntime.runMain(program.pipe(Effect.provide(LoadTestRepository.Default.pipe(Layer.provide(DatabaseLive)))))
