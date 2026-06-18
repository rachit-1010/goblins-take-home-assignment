import { HttpRouter, HttpServerResponse } from "@effect/platform"
import { Effect } from "effect"

/**
 * Liveness endpoint. Intentionally does no database work so the API reports
 * healthy as soon as the process is accepting connections.
 */
export const healthRouter = HttpRouter.empty.pipe(
  HttpRouter.get("/health", Effect.succeed(HttpServerResponse.text("ok")))
)
