import { Effect, Layer, Redacted } from "effect"
import { AppConfig } from "../config/AppConfig"
import { make } from "./ChatCompletionsClient"
import { ModelClient } from "./ModelClient"

/**
 * Provides the `ModelClient` whose implementation is chosen by config: the real
 * OpenRouter API when GRADING_MODEL=openrouter, otherwise the free mock service
 * (see docs/adr/0003). Requires an `HttpClient` from the consuming service.
 */
export const ModelClientLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const config = yield* AppConfig

    const options =
      config.grading.model === "openrouter"
        ? {
            baseUrl: config.openRouter.baseUrl,
            apiKey: Redacted.value(config.openRouter.apiKey),
            model: config.openRouter.model
          }
        : {
            // The mock mounts the same `/v1/chat/completions` path, so we reach
            // it with the identical client by appending `/v1` to its base URL.
            baseUrl: `${config.mock.url}/v1`,
            apiKey: "",
            model: "mock"
          }

    return Layer.effect(ModelClient, make(options))
  })
).pipe(Layer.provide(AppConfig.Default))
