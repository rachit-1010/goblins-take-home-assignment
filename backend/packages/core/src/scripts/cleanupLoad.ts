import { NodeRuntime } from "@effect/platform-node"
import { Effect, Layer } from "effect"
import { DatabaseLive } from "../db/Database"
import { LoadTestRepository } from "../repositories/LoadTestRepository"

/** CLI: remove all load-test data (synthetic 'LoadTest' assignments and cascade). */
const program = Effect.gen(function* () {
  const repo = yield* LoadTestRepository
  const removed = yield* repo.cleanup()
  yield* Effect.logInfo(`Removed ${removed} load-test assignment(s)`)
})

NodeRuntime.runMain(program.pipe(Effect.provide(LoadTestRepository.Default.pipe(Layer.provide(DatabaseLive)))))
