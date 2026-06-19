import { HttpClient, HttpClientRequest } from "@effect/platform"
import { Effect } from "effect"
import { ModelError } from "./ModelClient"

/**
 * Shared low-level call to an OpenAI-compatible chat-completions endpoint.
 * Both the grader and the rubric generator use this so the HTTP request,
 * auth, status handling, and content extraction live in exactly one place
 * (DRY). Returns the assistant's text content; non-2xx becomes a ModelError
 * carrying the status so callers can decide whether to retry/fallback.
 */

export interface ChatMessage {
  readonly role: "system" | "user" | "assistant"
  readonly content: unknown
}

export interface ChatRequest {
  readonly baseUrl: string
  readonly apiKey: string
  readonly model: string
  readonly messages: ReadonlyArray<ChatMessage>
  // When true, ask the model to return a JSON object (response_format).
  readonly jsonObject?: boolean
}

/**
 * Parse a JSON object out of a model's text response. Real models don't always
 * honor json_object mode — they may wrap the JSON in ```json fences or add
 * prose around it — so we strip fences and, failing a direct parse, fall back
 * to the first `{ … }` span. Throws if no JSON object is present.
 */
export const extractJson = (content: string): unknown => {
  const cleaned = content.replace(/```(?:json)?/gi, "").trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const first = cleaned.indexOf("{")
    const last = cleaned.lastIndexOf("}")
    if (first !== -1 && last > first) return JSON.parse(cleaned.slice(first, last + 1))
    throw new Error("no JSON object found in model response")
  }
}

// OpenAI-style responses nest the assistant text at choices[0].message.content.
const extractContent = (payload: unknown): string => {
  const choices = (payload as { choices?: ReadonlyArray<{ message?: { content?: unknown } }> }).choices
  const content = choices?.[0]?.message?.content
  return typeof content === "string" ? content : ""
}

export const postChatCompletion = (client: HttpClient.HttpClient, request: ChatRequest) =>
  Effect.gen(function* () {
    const body: Record<string, unknown> = { model: request.model, messages: request.messages }
    if (request.jsonObject) body.response_format = { type: "json_object" }

    const httpRequest = HttpClientRequest.post(`${request.baseUrl}/chat/completions`).pipe(
      HttpClientRequest.setHeaders({
        Authorization: `Bearer ${request.apiKey}`,
        "Content-Type": "application/json"
      }),
      HttpClientRequest.bodyUnsafeJson(body)
    )

    const response = yield* client.execute(httpRequest)

    // The HttpClient does not fail on non-2xx by default; surface it explicitly.
    if (response.status >= 400) {
      return yield* Effect.fail(
        new ModelError({ reason: `model returned ${response.status}`, status: response.status })
      )
    }

    const payload = yield* response.json
    return extractContent(payload)
  }).pipe(Effect.scoped)
