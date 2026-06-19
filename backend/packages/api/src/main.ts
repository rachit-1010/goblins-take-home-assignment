import { HttpMiddleware, HttpRouter, HttpServer } from "@effect/platform"
import { NodeHttpClient, NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import {
  AppConfig,
  AssignmentRepository,
  AssignmentService,
  DatabaseLive,
  LoadTestRepository,
  QuestionRepository,
  RubricGenerator,
  StudentService,
  SubmissionRepository,
  SubmissionService
} from "@goblins/core"
import { Effect, Layer } from "effect"
import { createServer } from "node:http"
import { healthRouter } from "./http/healthRoutes"
import { loadTestRouter } from "./http/loadTestRoutes"
import { metricsRouter } from "./http/metricsRoutes"
import { mockModelRouter } from "./http/mockModelRoutes"
import { studentRouter } from "./http/studentRoutes"
import { teacherRouter } from "./http/teacherRoutes"

/**
 * API service entrypoint. Composes the route modules and wires the dependency
 * graph: HTTP handlers -> services -> (repositories + RubricGenerator) ->
 * (Postgres + HttpClient + config). Each layer is provided exactly once.
 */

// CORS so the separately-deployed SPA (different origin) can call the API.
// Origins are read from the environment here (not Effect Config) because the
// middleware is applied during static router composition. Set
// CORS_ALLOWED_ORIGINS (comma-separated) in prod to lock it to the frontend;
// unset = allow any origin, which is convenient for local dev.
const corsAllowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0)

const router = HttpRouter.concatAll(
  healthRouter,
  teacherRouter,
  studentRouter,
  metricsRouter,
  mockModelRouter,
  loadTestRouter
).pipe(HttpMiddleware.cors(corsAllowedOrigins.length > 0 ? { allowedOrigins: corsAllowedOrigins } : undefined))

// Data-access layers; all need the SqlClient from DatabaseLive.
const RepositoriesLive = Layer.mergeAll(
  AssignmentRepository.Default,
  QuestionRepository.Default,
  SubmissionRepository.Default,
  LoadTestRepository.Default
)

// Domain layer exposed to the HTTP handlers: the services, plus the
// repositories themselves (the metrics endpoint reads SubmissionRepository
// directly). RepositoriesLive is both provided to the services and re-exposed;
// layer memoisation means a single shared instance of each.
const DomainLive = Layer.mergeAll(
  AssignmentService.Default,
  StudentService.Default,
  SubmissionService.Default,
  RepositoriesLive,
  AppConfig.Default
).pipe(
  Layer.provide(RepositoriesLive),
  Layer.provide(RubricGenerator.Default),
  Layer.provide(DatabaseLive),
  Layer.provide(NodeHttpClient.layer),
  Layer.provide(AppConfig.Default)
)

// The listen port is config-driven, so the server layer is built inside an effect.
const ServerLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const config = yield* AppConfig
    return NodeHttpServer.layer(() => createServer(), { port: config.api.port })
  })
).pipe(Layer.provide(AppConfig.Default))

const HttpLive = HttpServer.serve(router).pipe(
  HttpServer.withLogAddress,
  Layer.provide(ServerLive),
  Layer.provide(DomainLive)
)

NodeRuntime.runMain(Layer.launch(HttpLive))
