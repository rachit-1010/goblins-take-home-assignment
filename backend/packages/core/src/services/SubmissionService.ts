import { Effect } from "effect"
import { ConflictError, NotFoundError, ValidationError } from "../domain/errors"
import { SubmissionRepository } from "../repositories/SubmissionRepository"

/**
 * Business logic for submitting work, polling for a grade, and the teacher's
 * manual score override.
 */
export class SubmissionService extends Effect.Service<SubmissionService>()(
  "@goblins/core/SubmissionService",
  {
    effect: Effect.gen(function* () {
      const submissions = yield* SubmissionRepository

      const requireSubmission = (id: string) =>
        submissions.findById(id).pipe(
          Effect.flatMap((found) =>
            found ? Effect.succeed(found) : Effect.fail(new NotFoundError({ entity: "submission", id }))
          )
        )

      // Accept either a raw base64 string or a data URL the canvas produces.
      const decodeImage = (imageBase64: string) =>
        Effect.try({
          try: () => {
            const base64 = imageBase64.replace(/^data:image\/\w+;base64,/, "")
            const bytes = Buffer.from(base64, "base64")
            if (bytes.length === 0) throw new Error("empty image")
            return bytes as Uint8Array
          },
          catch: () => new ValidationError({ reason: "invalid base64 image" })
        })

      /**
       * Submit whiteboard work and enqueue it for grading. One-shot: only a
       * `not_started` submission is accepted. The status-guarded UPDATE makes
       * this race-safe — zero rows updated means it was already submitted (409).
       */
      const submit = (submissionId: string, imageBase64: string) =>
        Effect.gen(function* () {
          const image = yield* decodeImage(imageBase64)
          const submission = yield* requireSubmission(submissionId)
          if (submission.status !== "not_started") {
            return yield* Effect.fail(new ConflictError({ reason: `submission already ${submission.status}` }))
          }
          const rows = yield* submissions.submit(submissionId, image)
          if (rows.length === 0) {
            return yield* Effect.fail(new ConflictError({ reason: "submission already submitted" }))
          }
          return { id: submissionId, status: "pending" as const }
        })

      /**
       * Poll a submission. Students see only their status and, once graded, the
       * effective score (teacher override wins) — never reasoning/confidence.
       */
      const get = (submissionId: string) =>
        requireSubmission(submissionId).pipe(
          Effect.map((submission) => ({
            id: submission.id,
            status: submission.status,
            score: submission.status === "graded" ? submission.teacherScore ?? submission.score : null
          }))
        )

      /** Teacher manual override of a submission's score. */
      const overrideScore = (submissionId: string, score: number) =>
        requireSubmission(submissionId).pipe(
          Effect.zipRight(submissions.setTeacherScore(submissionId, score)),
          Effect.zipRight(requireSubmission(submissionId))
        )

      return { submit, get, overrideScore } as const
    })
  }
) {}
