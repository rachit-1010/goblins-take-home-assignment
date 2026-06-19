import { HttpClient } from "@effect/platform"
import { Effect, Schema } from "effect"
import { Grade } from "../domain/Grade"
import type { Rubric } from "../domain/Rubric"
import { extractJson, postChatCompletion } from "./chatCompletions"
import { ModelError, type GradeRequest } from "./ModelClient"

/**
 * A grading client that speaks the OpenAI-compatible chat-completions protocol.
 *
 * Both the real OpenRouter API and the mock service expose this same protocol,
 * so this single implementation backs both — the only difference is the base
 * URL / key passed in (DRY; see docs/adr/0003). The worker therefore exercises
 * the identical HTTP path whether grading for real or load-testing.
 */

const SYSTEM_PROMPT =
  "You are a fair, consistent math teacher grading a student's handwritten work. " +
  "Grade strictly against the rubric. Respond with ONLY a JSON object of the form " +
  '{"score": <number>, "reasoning": <string>, "confidence": <number between 0 and 1>}.'

// Turn the rubric into a compact prompt the model can grade against.
const buildUserText = (prompt: string, rubric: Rubric): string => {
  const totalPoints = rubric.reduce((sum, criterion) => sum + criterion.points, 0)
  const criteria = rubric.map((c, i) => `${i + 1}. (${c.points} pts) ${c.text}`).join("\n")
  return `Problem:\n${prompt}\n\nRubric (total ${totalPoints} points):\n${criteria}\n\n` +
    "Grade the attached handwritten work and return the JSON grade."
}

const decodeGrade = Schema.decodeUnknown(Grade)

const parseJson = (content: string) =>
  Effect.try({
    try: () => extractJson(content),
    catch: (error) => new ModelError({ reason: `invalid grade JSON: ${String(error)}` })
  })

export interface ChatCompletionsOptions {
  readonly baseUrl: string
  readonly apiKey: string
  readonly model: string
}

export const make = (options: ChatCompletionsOptions) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient

    const grade = (request: GradeRequest) =>
      Effect.gen(function* () {
        const dataUrl = `data:image/png;base64,${Buffer.from(request.image).toString("base64")}`
        const content = yield* postChatCompletion(client, {
          baseUrl: options.baseUrl,
          apiKey: options.apiKey,
          model: options.model,
          jsonObject: true,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: [
                { type: "text", text: buildUserText(request.prompt, request.rubric) },
                { type: "image_url", image_url: { url: dataUrl } }
              ]
            }
          ]
        })
        const parsed = yield* parseJson(content)
        return yield* decodeGrade(parsed)
      }).pipe(
        // Normalise any failure (HTTP, parse, decode) into a ModelError so the
        // worker has a single error type to reason about for retries.
        Effect.catchAll((error) =>
          error instanceof ModelError
            ? Effect.fail(error)
            : Effect.fail(new ModelError({ reason: String(error) }))
        )
      )

    return { grade } as const
  })
