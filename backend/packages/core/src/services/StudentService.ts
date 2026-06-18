import { Effect } from "effect"
import { ConflictError, NotFoundError } from "../domain/errors"
import { AssignmentRepository } from "../repositories/AssignmentRepository"
import { QuestionRepository } from "../repositories/QuestionRepository"
import { SubmissionRepository } from "../repositories/SubmissionRepository"

/**
 * Student-facing business logic: joining an assignment by access code and
 * listing joined assignments. Students see question prompts and their own
 * submission status — never the rubric.
 */
export class StudentService extends Effect.Service<StudentService>()(
  "@goblins/core/StudentService",
  {
    effect: Effect.gen(function* () {
      const assignments = yield* AssignmentRepository
      const questions = yield* QuestionRepository
      const submissions = yield* SubmissionRepository

      /**
       * Join by access code: enrolls the student (idempotent) and returns the
       * questions plus this student's submission id/status for each.
       * Edge cases: unknown code -> 404; unpublished assignment -> 409.
       */
      const join = (accessCode: string, studentName: string) =>
        Effect.gen(function* () {
          const assignment = yield* assignments.findByAccessCode(accessCode)
          if (!assignment) {
            return yield* Effect.fail(new NotFoundError({ entity: "access code", id: accessCode }))
          }
          if (!assignment.publishedAt) {
            return yield* Effect.fail(new ConflictError({ reason: "assignment is not published yet" }))
          }

          yield* submissions.enroll(assignment.id, studentName)
          const questionList = yield* questions.listByAssignment(assignment.id)
          const submissionList = yield* submissions.listByAssignment(assignment.id)
          const mine = submissionList.filter((s) => s.studentName === studentName)

          return {
            assignment: { id: assignment.id, title: assignment.title },
            questions: questionList.map((question) => {
              const submission = mine.find((s) => s.questionId === question.id)
              return {
                id: question.id,
                prompt: question.prompt,
                order: question.order,
                submissionId: submission?.id ?? null,
                status: submission?.status ?? "not_started"
              }
            })
          }
        })

      /** Assignments this student has joined (derived from their submissions). */
      const listAssignments = (studentName: string) =>
        submissions.listAssignmentIdsByStudent(studentName).pipe(
          Effect.flatMap((ids) =>
            Effect.forEach(ids, (id) => assignments.findById(id), { concurrency: "unbounded" })
          ),
          Effect.map((found) =>
            found
              .filter((assignment) => assignment !== undefined)
              .map((assignment) => ({ id: assignment.id, title: assignment.title }))
          )
        )

      return { join, listAssignments } as const
    })
  }
) {}
