import { HttpRouter, HttpServerResponse } from "@effect/platform"
import { Effect } from "effect"

/**
 * Placeholder API surface for the auto-grader. The routes and their contracts
 * are declared here so the shape of the API is visible, but the handlers are
 * stubbed (501) — business logic and request validation land in the next step.
 *
 * Planned endpoints (see product.md):
 *  - POST   /api/assignments                      create an assignment
 *  - GET    /api/assignments?teacher=<name>        list a teacher's assignments
 *  - POST   /api/assignments/:id/questions         add a question
 *  - POST   /api/assignments/:id/publish           publish (locks the rubric)
 *  - GET    /api/assignments/by-code/:accessCode   student joins via share code
 *  - POST   /api/submissions/:id                   submit whiteboard work
 *  - GET    /api/submissions/:id                   poll for the grade
 */
const notImplemented = Effect.succeed(
  HttpServerResponse.text("not implemented", { status: 501 })
)

export const apiRouter = HttpRouter.empty.pipe(
  HttpRouter.post("/api/assignments", notImplemented),
  HttpRouter.get("/api/assignments", notImplemented),
  HttpRouter.post("/api/assignments/:id/questions", notImplemented),
  HttpRouter.post("/api/assignments/:id/publish", notImplemented),
  HttpRouter.get("/api/assignments/by-code/:accessCode", notImplemented),
  HttpRouter.post("/api/submissions/:id", notImplemented),
  HttpRouter.get("/api/submissions/:id", notImplemented)
)
