import { HttpClient, HttpClientRequest } from "@effect/platform"
import { Effect, Schema } from "effect"
import { Grade } from "../domain/Grade"
import type { Rubric } from "../domain/Rubric"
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

// OpenAI-style responses nest the assistant text at choices[0].message.content.
// We read defensively because we don't control the upstream shape.
const extractContent = (payload: unknown): string => {
  const choices = (payload as { choices?: ReadonlyArray<{ message?: { content?: unknown } }> }).choices
  const content = choices?.[0]?.message?.content
  return typeof content === "string" ? content : ""
}

const parseJson = (content: string) =>
  Effect.try({
    try: () => JSON.parse(content) as unknown,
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
        const body = {
          model: options.model,
          response_format: { type: "json_object" },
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
        }

        const httpRequest = HttpClientRequest.post(`${options.baseUrl}/chat/completions`).pipe(
          HttpClientRequest.setHeaders({
            Authorization: `Bearer ${options.apiKey}`,
            "Content-Type": "application/json"
          }),
          HttpClientRequest.bodyUnsafeJson(body)
        )

        const response = yield* client.execute(httpRequest)

        // The HttpClient does not fail on non-2xx by default; surface upstream
        // errors (e.g. 429) as a retryable ModelError carrying the status.
        if (response.status >= 400) {
          return yield* Effect.fail(
            new ModelError({ reason: `model returned ${response.status}`, status: response.status })
          )
        }

        const payload = yield* response.json
        const parsed = yield* parseJson(extractContent(payload))
        return yield* decodeGrade(parsed)
      }).pipe(
        Effect.scoped,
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
