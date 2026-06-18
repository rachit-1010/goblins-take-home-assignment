import { HttpRouter, HttpServer } from "@effect/platform"
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import {
  AppConfig,
  AssignmentRepository,
  DatabaseLive,
  QuestionRepository,
  SubmissionRepository
} from "@goblins/core"
import { Effect, Layer } from "effect"
import { createServer } from "node:http"
import { apiRouter } from "./http/apiRoutes"
import { healthRouter } from "./http/healthRoutes"

/**
 * API service entrypoint. Composes the route modules and serves them, wiring in
 * the repository layers so the (deferred) handlers can depend on them without
 * changing this bootstrap. The Postgres driver connects lazily, so /health is
 * available even when the database is unreachable.
 */

const router = HttpRouter.concatAll(healthRouter, apiRouter)

// The listen port is config-driven, so the server layer is built inside an effect.
const ServerLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const config = yield* AppConfig
    return NodeHttpServer.layer(() => createServer(), { port: config.api.port })
  })
).pipe(Layer.provide(AppConfig.Default))

const ServicesLive = Layer.mergeAll(
  AssignmentRepository.Default,
  QuestionRepository.Default,
  SubmissionRepository.Default
).pipe(Layer.provide(DatabaseLive))

const HttpLive = HttpServer.serve(router).pipe(
  HttpServer.withLogAddress,
  Layer.provide(ServerLive),
  Layer.provide(ServicesLive),
  Layer.provide(AppConfig.Default)
)

NodeRuntime.runMain(Layer.launch(HttpLive))
