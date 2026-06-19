import { Effect } from "effect"
import type { Assignment } from "../domain/Assignment"
import { ConflictError, NotFoundError } from "../domain/errors"
import { AssignmentRepository } from "../repositories/AssignmentRepository"
import { QuestionRepository } from "../repositories/QuestionRepository"
import { SubmissionRepository } from "../repositories/SubmissionRepository"

/**
 * Student-facing business logic: joining an assignment by access code, listing
 * joined assignments, and re-opening one to solve. Students see question
 * prompts and their own submission status — never the rubric.
 */
export class StudentService extends Effect.Service<StudentService>()(
  "@goblins/core/StudentService",
  {
    effect: Effect.gen(function* () {
      const assignments = yield* AssignmentRepository
      const questions = yield* QuestionRepository
      const submissions = yield* SubmissionRepository

      // The student's view of an assignment: question prompts plus this
      // student's submission id/status for each. Shared by join + getAssignmentView.
      const buildAssignmentView = (assignment: Assignment, studentName: string) =>
        Effect.gen(function* () {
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

      /**
       * Join by access code: enrolls the student (idempotent) and returns their
       * view. Edge cases: unknown code -> 404; unpublished assignment -> 409.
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
          return yield* buildAssignmentView(assignment, studentName)
        })

      /**
       * Re-open an already-joined assignment to solve (no access code needed).
       * Edge case: unknown assignment or a student who never joined -> 404.
       */
      const getAssignmentView = (studentName: string, assignmentId: string) =>
        Effect.gen(function* () {
          const assignment = yield* assignments.findById(assignmentId)
          if (!assignment) {
            return yield* Effect.fail(new NotFoundError({ entity: "assignment", id: assignmentId }))
          }
          const view = yield* buildAssignmentView(assignment, studentName)
          if (view.questions.every((question) => question.submissionId === null)) {
            return yield* Effect.fail(new NotFoundError({ entity: "enrollment", id: assignmentId }))
          }
          return view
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

      return { join, getAssignmentView, listAssignments } as const
    })
  }
) {}
