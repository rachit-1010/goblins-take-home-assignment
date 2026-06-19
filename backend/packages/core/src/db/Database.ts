import { PgClient } from "@effect/sql-pg"
import { Config } from "effect"

/**
 * The Postgres connection layer for the whole backend. Built from the redacted
 * DATABASE_URL config. The driver connects lazily on first query, so providing
 * this layer does not open a connection at boot — services that never query
 * (e.g. an API health check) can start without a reachable database.
 *
 * Exposes both `PgClient` and the generic `SqlClient` to the rest of the app.
 */
export const DatabaseLive = PgClient.layerConfig({
  url: Config.redacted("DATABASE_URL"),
  // Pool size matters under load: too few connections serialise concurrent
  // queries. Tunable so the API and worker can be sized independently.
  maxConnections: Config.integer("DB_MAX_CONNECTIONS").pipe(Config.withDefault(20))
})
