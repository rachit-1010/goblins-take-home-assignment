import { HttpClient } from "@effect/platform"
import { Effect, Redacted, Schema } from "effect"
import { AppConfig } from "../config/AppConfig"
import { Rubric } from "../domain/Rubric"
import { extractJson, postChatCompletion } from "./chatCompletions"

/**
 * Generates a grading rubric for a question prompt via the real OpenRouter
 * model. This is a low-volume teacher action (not part of the load-tested
 * grading path), so it always uses the real model regardless of GRADING_MODEL.
 *
 * Edge case: if no API key is configured or the call fails, it falls back to a
 * sensible default rubric and logs a warning — the app stays usable (and free)
 * without an OpenRouter key.
 */

// Returned when the model is unavailable; a reasonable starting point a teacher
// can edit. Sums to 10 points like a typical generated rubric.
const DEFAULT_RUBRIC: Rubric = [
  { text: "Correct final answer", points: 6 },
  { text: "Clear, correct working shown", points: 4 }
]

const SYSTEM_PROMPT =
  "You generate concise grading rubrics for math problems. Return ONLY a JSON object " +
  '{"criteria": [{"text": <string>, "points": <integer>}]} with 2-4 criteria whose points sum to about 10.'

// json_object mode requires an object, so the array is nested under `criteria`.
const RubricEnvelope = Schema.Struct({ criteria: Rubric })
const decodeEnvelope = Schema.decodeUnknown(RubricEnvelope)

export class RubricGenerator extends Effect.Service<RubricGenerator>()(
  "@goblins/core/RubricGenerator",
  {
    effect: Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient
      const config = yield* AppConfig
      const apiKey = Redacted.value(config.openRouter.apiKey)

      const generate = (prompt: string): Effect.Effect<Rubric> => {
        // No key -> don't even attempt a call; use the default immediately.
        if (apiKey === "") {
          return Effect.logWarning("OPENROUTER_API_KEY not set; using default rubric").pipe(
            Effect.as(DEFAULT_RUBRIC)
          )
        }

        return postChatCompletion(client, {
          baseUrl: config.openRouter.baseUrl,
          apiKey,
          model: config.openRouter.model,
          jsonObject: true,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: `Problem: ${prompt}` }
          ]
        }).pipe(
          Effect.flatMap((content) => Effect.try(() => extractJson(content))),
          Effect.flatMap(decodeEnvelope),
          Effect.map((envelope) => envelope.criteria),
          // Any failure (HTTP, parse, decode) -> log and fall back, never fail.
          Effect.tapError((error) => Effect.logWarning(`rubric generation failed; using default: ${error}`)),
          Effect.orElseSucceed(() => DEFAULT_RUBRIC)
        )
      }

      return { generate } as const
    })
  }
) {}
