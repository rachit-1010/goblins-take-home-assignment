import { HttpRouter, HttpServerRequest } from "@effect/platform"
import { StudentService, SubmissionService } from "@goblins/core"
import { Effect, Schema } from "effect"
import { handleErrors, json } from "./responses"

/**
 * Student-facing HTTP routes: join by access code, list joined assignments,
 * submit whiteboard work (async -> 202), and poll for the grade.
 */

const IdParam = Schema.Struct({ id: Schema.String })
const NameParam = Schema.Struct({ name: Schema.String })
const NameAssignmentParam = Schema.Struct({ name: Schema.String, assignmentId: Schema.String })
const JoinBody = Schema.Struct({ accessCode: Schema.String, studentName: Schema.String })
const SubmitBody = Schema.Struct({ imageBase64: Schema.String })

const join = Effect.gen(function* () {
  const service = yield* StudentService
  const body = yield* HttpServerRequest.schemaBodyJson(JoinBody)
  return json(yield* service.join(body.accessCode, body.studentName))
}).pipe(handleErrors)

const listAssignments = Effect.gen(function* () {
  const service = yield* StudentService
  const { name } = yield* HttpRouter.schemaPathParams(NameParam)
  return json(yield* service.listAssignments(name))
}).pipe(handleErrors)

// Re-open a joined assignment to solve (questions + this student's submissions).
const assignmentView = Effect.gen(function* () {
  const service = yield* StudentService
  const { name, assignmentId } = yield* HttpRouter.schemaPathParams(NameAssignmentParam)
  return json(yield* service.getAssignmentView(name, assignmentId))
}).pipe(handleErrors)

// Async grading: accept fast and return 202; the student polls GET below.
const submit = Effect.gen(function* () {
  const service = yield* SubmissionService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  const body = yield* HttpServerRequest.schemaBodyJson(SubmitBody)
  return json(yield* service.submit(id, body.imageBase64), 202)
}).pipe(handleErrors)

const poll = Effect.gen(function* () {
  const service = yield* SubmissionService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  return json(yield* service.get(id))
}).pipe(handleErrors)

export const studentRouter = HttpRouter.empty.pipe(
  HttpRouter.post("/api/assignments/join", join),
  HttpRouter.get("/api/students/:name/assignments", listAssignments),
  HttpRouter.get("/api/students/:name/assignments/:assignmentId", assignmentView),
  HttpRouter.post("/api/submissions/:id", submit),
  HttpRouter.get("/api/submissions/:id", poll)
)
