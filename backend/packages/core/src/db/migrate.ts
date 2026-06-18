import { NodeRuntime } from "@effect/platform-node"
import { SqlClient } from "@effect/sql"
import { Effect } from "effect"
import * as Fs from "node:fs"
import * as Path from "node:path"
import { fileURLToPath } from "node:url"
import { DatabaseLive } from "./Database"

/**
 * Minimal forward-only SQL migrator.
 *
 * Responsibility: apply any `.sql` files in ./migrations that have not yet been
 * recorded in the `_migration` table, each inside its own transaction, in
 * filename order. Chosen over @effect/sql's PgMigrator to keep migrations as
 * plain SQL files with no TS-loader/CommandExecutor wiring (see docs/adr/0001).
 *
 * Edge cases handled up front: already-applied files are skipped; a failing
 * file rolls back its transaction and aborts the run so we never record a
 * half-applied migration.
 */

const migrationsDir = Path.join(Path.dirname(fileURLToPath(import.meta.url)), "migrations")

const program = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  yield* sql`
    CREATE TABLE IF NOT EXISTS _migration (
      name       text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`

  const applied = yield* sql<{ name: string }>`SELECT name FROM _migration`
  const appliedNames = new Set(applied.map((row) => row.name))

  const files = Fs.readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort()

  for (const file of files) {
    if (appliedNames.has(file)) continue

    const ddl = Fs.readFileSync(Path.join(migrationsDir, file), "utf8")
    yield* Effect.logInfo(`Applying migration ${file}`)
    yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* sql.unsafe(ddl)
        yield* sql`INSERT INTO _migration (name) VALUES (${file})`
      })
    )
  }

  yield* Effect.logInfo("Migrations up to date")
})

NodeRuntime.runMain(program.pipe(Effect.provide(DatabaseLive)))
