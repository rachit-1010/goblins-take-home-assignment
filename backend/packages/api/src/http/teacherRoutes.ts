import { HttpRouter, HttpServerRequest } from "@effect/platform"
import { AssignmentService, Rubric, SubmissionService } from "@goblins/core"
import { Effect, Schema } from "effect"
import { handleErrors, json } from "./responses"

/**
 * Teacher-facing HTTP routes. Handlers only parse/validate input, call the
 * service, and serialise the result; all rules live in AssignmentService /
 * SubmissionService. Failures are mapped to status codes by handleErrors.
 */

const IdParam = Schema.Struct({ id: Schema.String })
const TeacherQuery = Schema.Struct({ teacher: Schema.String })
const CreateAssignmentBody = Schema.Struct({ teacherName: Schema.String, title: Schema.String })
const AddQuestionBody = Schema.Struct({ prompt: Schema.String })
const UpdateQuestionBody = Schema.Struct({ prompt: Schema.String, rubric: Rubric })
const ScoreBody = Schema.Struct({ score: Schema.Number })

const create = Effect.gen(function* () {
  const service = yield* AssignmentService
  const body = yield* HttpServerRequest.schemaBodyJson(CreateAssignmentBody)
  const assignment = yield* service.create(body)
  return json(assignment, 201)
}).pipe(handleErrors)

const list = Effect.gen(function* () {
  const service = yield* AssignmentService
  const { teacher } = yield* HttpRouter.schemaParams(TeacherQuery)
  return json(yield* service.listByTeacher(teacher))
}).pipe(handleErrors)

const addQuestion = Effect.gen(function* () {
  const service = yield* AssignmentService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  const body = yield* HttpServerRequest.schemaBodyJson(AddQuestionBody)
  return json(yield* service.addQuestion(id, body.prompt), 201)
}).pipe(handleErrors)

const updateQuestion = Effect.gen(function* () {
  const service = yield* AssignmentService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  const body = yield* HttpServerRequest.schemaBodyJson(UpdateQuestionBody)
  return json(yield* service.updateQuestion(id, body.prompt, body.rubric))
}).pipe(handleErrors)

const generateRubric = Effect.gen(function* () {
  const service = yield* AssignmentService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  return json({ rubric: yield* service.generateRubric(id) })
}).pipe(handleErrors)

const publish = Effect.gen(function* () {
  const service = yield* AssignmentService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  return json(yield* service.publish(id))
}).pipe(handleErrors)

const report = Effect.gen(function* () {
  const service = yield* AssignmentService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  return json(yield* service.getReport(id))
}).pipe(handleErrors)

const overrideScore = Effect.gen(function* () {
  const service = yield* SubmissionService
  const { id } = yield* HttpRouter.schemaPathParams(IdParam)
  const body = yield* HttpServerRequest.schemaBodyJson(ScoreBody)
  return json(yield* service.overrideScore(id, body.score))
}).pipe(handleErrors)

export const teacherRouter = HttpRouter.empty.pipe(
  HttpRouter.post("/api/assignments", create),
  HttpRouter.get("/api/assignments", list),
  HttpRouter.post("/api/assignments/:id/questions", addQuestion),
  HttpRouter.put("/api/questions/:id", updateQuestion),
  HttpRouter.post("/api/questions/:id/generate-rubric", generateRubric),
  HttpRouter.post("/api/assignments/:id/publish", publish),
  HttpRouter.get("/api/assignments/:id/report", report),
  HttpRouter.put("/api/submissions/:id/score", overrideScore)
)
