import { NodeRuntime } from "@effect/platform-node"
import { SqlClient } from "@effect/sql"
import { Effect } from "effect"
import { DatabaseLive } from "../db/Database"

/**
 * Remove all load-test data (assignments seeded as teacher 'LoadTest', cascading
 * to their questions and submissions), so the DB is clean between runs.
 */
const program = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const deleted = yield* sql<{ id: string }>`DELETE FROM assignment WHERE teacher_name = 'LoadTest' RETURNING id`
  yield* Effect.logInfo(`Removed ${deleted.length} load-test assignment(s)`)
})

NodeRuntime.runMain(program.pipe(Effect.provide(DatabaseLive)))
