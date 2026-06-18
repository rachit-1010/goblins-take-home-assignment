import { HttpServerResponse } from "@effect/platform"
import { ConflictError, NotFoundError, ValidationError } from "@goblins/core"
import { Effect } from "effect"

/**
 * Shared HTTP response helpers for the API.
 *
 * JSON is serialised via `text(JSON.stringify(...))` with a JSON content type so
 * building a response can never itself fail (unlike HttpServerResponse.json,
 * which returns a fallible effect). This keeps handler error channels clean.
 */
export const json = (value: unknown, status = 200): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.text(JSON.stringify(value), { status, contentType: "application/json" })

/**
 * Map any handler failure to an HTTP response by its tag. Domain errors become
 * 4xx; request-parsing failures (Schema/body) become 400; everything else 500.
 * Using a single runtime switch (rather than per-handler catchTags) keeps every
 * route's error handling identical regardless of its specific error union.
 */
const errorToResponse = (error: unknown): HttpServerResponse.HttpServerResponse => {
  const tag = (error as { _tag?: string })._tag
  switch (tag) {
    case "NotFoundError": {
      const e = error as NotFoundError
      return json({ error: `${e.entity} not found`, id: e.id }, 404)
    }
    case "ConflictError":
      return json({ error: (error as ConflictError).reason }, 409)
    case "ValidationError":
      return json({ error: (error as ValidationError).reason }, 400)
    case "ParseError":
      return json({ error: "invalid request", detail: String((error as { message?: string }).message ?? "") }, 400)
    case "RequestError":
      return json({ error: "invalid or missing request body" }, 400)
    default:
      return json({ error: "internal server error" }, 500)
  }
}

// 5xx-mapped failures are unexpected (not a domain rule), so log them. Domain
// 4xx errors are normal control flow and stay quiet.
const isServerError = (error: unknown): boolean => {
  const tag = (error as { _tag?: string })._tag
  return tag !== "NotFoundError" && tag !== "ConflictError" && tag !== "ValidationError" &&
    tag !== "ParseError" && tag !== "RequestError"
}

/** Wrap a handler so its typed failures are turned into HTTP responses. */
export const handleErrors = <R>(
  self: Effect.Effect<HttpServerResponse.HttpServerResponse, unknown, R>
): Effect.Effect<HttpServerResponse.HttpServerResponse, never, R> =>
  self.pipe(
    Effect.tapError((error) =>
      isServerError(error) ? Effect.logError("request failed", error) : Effect.void
    ),
    Effect.catchAll((error) => Effect.succeed(errorToResponse(error)))
  )
