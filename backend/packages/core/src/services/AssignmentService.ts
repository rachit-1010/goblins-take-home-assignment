import { Effect } from "effect"
import { randomBytes } from "node:crypto"
import { ConflictError, NotFoundError } from "../domain/errors"
import type { Rubric } from "../domain/Rubric"
import { RubricGenerator } from "../grading/RubricGenerator"
import { AssignmentRepository } from "../repositories/AssignmentRepository"
import { QuestionRepository } from "../repositories/QuestionRepository"
import { SubmissionRepository } from "../repositories/SubmissionRepository"

/**
 * Teacher-facing business logic for assignments, questions, rubrics, publishing,
 * and the grade report. All rules (publish-locks-rubric, can't-edit-after-publish,
 * publish-needs-questions) live here; SQL stays in the repositories.
 */

// Confidence below this flags a graded submission for teacher review. The model's
// self-reported confidence is a triage signal only, never ground truth.
const NEEDS_REVIEW_BELOW = 0.7

// Unambiguous alphabet (no O/0/I/1) so access codes are easy to read and share.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const genAccessCode = Effect.sync(() => {
  const bytes = randomBytes(6)
  let code = ""
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]
  return code
})

export class AssignmentService extends Effect.Service<AssignmentService>()(
  "@goblins/core/AssignmentService",
  {
    effect: Effect.gen(function* () {
      const assignments = yield* AssignmentRepository
      const questions = yield* QuestionRepository
      const submissions = yield* SubmissionRepository
      const rubricGenerator = yield* RubricGenerator

      // Load an assignment or fail with a typed 404-mapped error.
      const requireAssignment = (id: string) =>
        assignments.findById(id).pipe(
          Effect.flatMap((found) =>
            found ? Effect.succeed(found) : Effect.fail(new NotFoundError({ entity: "assignment", id }))
          )
        )

      const requireQuestion = (id: string) =>
        questions.findById(id).pipe(
          Effect.flatMap((found) =>
            found ? Effect.succeed(found) : Effect.fail(new NotFoundError({ entity: "question", id }))
          )
        )

      // Editing questions/rubrics is only allowed before publishing (rubric lock).
      const assertEditable = (assignmentId: string) =>
        requireAssignment(assignmentId).pipe(
          Effect.flatMap((assignment) =>
            assignment.publishedAt
              ? Effect.fail(new ConflictError({ reason: "assignment is published; rubric is locked" }))
              : Effect.succeed(assignment)
          )
        )

      const create = (input: { teacherName: string; title: string }) =>
        // Retry regenerates the code, covering the rare access-code collision.
        Effect.gen(function* () {
          const accessCode = yield* genAccessCode
          return yield* assignments.createAssignment({
            teacherName: input.teacherName,
            accessCode,
            title: input.title
          })
        }).pipe(Effect.retry({ times: 5 }))

      const listByTeacher = (teacherName: string) => assignments.listByTeacher(teacherName)

      const addQuestion = (assignmentId: string, prompt: string) =>
        assertEditable(assignmentId).pipe(
          Effect.zipRight(questions.countByAssignment(assignmentId)),
          Effect.flatMap((order) =>
            questions.createQuestion({ assignmentId, prompt, rubric: [], order })
          )
        )

      const generateRubric = (questionId: string) =>
        requireQuestion(questionId).pipe(
          Effect.tap((question) => assertEditable(question.assignmentId)),
          Effect.flatMap((question) => rubricGenerator.generate(question.prompt)),
          Effect.tap((rubric) => questions.updateRubric(questionId, rubric))
        )

      const updateQuestion = (questionId: string, prompt: string, rubric: Rubric) =>
        requireQuestion(questionId).pipe(
          Effect.tap((question) => assertEditable(question.assignmentId)),
          Effect.zipRight(questions.update(questionId, prompt, rubric)),
          Effect.zipRight(requireQuestion(questionId))
        )

      const publish = (assignmentId: string) =>
        Effect.gen(function* () {
          const assignment = yield* requireAssignment(assignmentId)
          if (assignment.publishedAt) {
            return yield* Effect.fail(new ConflictError({ reason: "assignment already published" }))
          }
          const count = yield* questions.countByAssignment(assignmentId)
          if (count === 0) {
            return yield* Effect.fail(
              new ConflictError({ reason: "cannot publish an assignment with no questions" })
            )
          }
          yield* assignments.publish(assignmentId)
          return yield* requireAssignment(assignmentId)
        })

      /**
       * Teacher report: each question with its per-student submissions, showing
       * the effective score (teacher override wins) and a needsReview flag.
       */
      const getReport = (assignmentId: string) =>
        Effect.all({
          assignment: requireAssignment(assignmentId),
          questionList: questions.listByAssignment(assignmentId),
          submissionList: submissions.listByAssignment(assignmentId)
        }).pipe(
          Effect.map(({ assignment, questionList, submissionList }) => ({
            assignment,
            questions: questionList.map((question) => ({
              id: question.id,
              prompt: question.prompt,
              rubric: question.rubric,
              order: question.order,
              submissions: submissionList
                .filter((submission) => submission.questionId === question.id)
                .map((submission) => ({
                  id: submission.id,
                  studentName: submission.studentName,
                  status: submission.status,
                  modelScore: submission.score,
                  teacherScore: submission.teacherScore,
                  effectiveScore: submission.teacherScore ?? submission.score,
                  reasoning: submission.reasoning,
                  confidence: submission.confidence,
                  needsReview:
                    submission.status === "graded" &&
                    submission.teacherScore === null &&
                    submission.confidence !== null &&
                    submission.confidence < NEEDS_REVIEW_BELOW
                }))
            }))
          }))
        )

      return {
        create,
        listByTeacher,
        addQuestion,
        generateRubric,
        updateQuestion,
        publish,
        getReport
      } as const
    })
  }
) {}
