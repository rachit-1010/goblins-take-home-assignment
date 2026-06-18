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
