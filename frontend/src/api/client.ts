/*
 * Thin, typed client for the Goblins API. One request() helper centralises
 * base URL, JSON handling, and error shaping; every endpoint is a small typed
 * wrapper. Response types are hand-written to mirror the backend payloads.
 */

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000"

export type SubmissionStatus = "not_started" | "pending" | "grading" | "graded" | "failed"

export interface RubricCriterion {
  text: string
  points: number
}
export type Rubric = RubricCriterion[]

export interface Assignment {
  id: string
  teacherName: string
  accessCode: string
  title: string
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Question {
  id: string
  assignmentId: string
  prompt: string
  rubric: Rubric
  order: number
}

export interface AssignmentSummary {
  id: string
  title: string
}

export interface StudentQuestion {
  id: string
  prompt: string
  order: number
  submissionId: string | null
  status: SubmissionStatus
}

export interface StudentAssignmentView {
  assignment: AssignmentSummary
  questions: StudentQuestion[]
}

export interface SubmissionView {
  id: string
  status: SubmissionStatus
  score: number | null
}

export interface ReportSubmission {
  id: string
  studentName: string
  status: SubmissionStatus
  modelScore: number | null
  teacherScore: number | null
  effectiveScore: number | null
  reasoning: string | null
  confidence: number | null
  needsReview: boolean
}

export interface ReportQuestion {
  id: string
  prompt: string
  rubric: Rubric
  order: number
  submissions: ReportSubmission[]
}

export interface Report {
  assignment: Assignment
  questions: ReportQuestion[]
}

/** Error carrying the HTTP status so callers can branch (e.g. 409 vs 404). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : undefined
  if (!response.ok) {
    throw new ApiError(response.status, data?.error ?? `request failed (${response.status})`)
  }
  return data as T
}

const enc = encodeURIComponent

export const api = {
  // Teacher
  createAssignment: (teacherName: string, title: string) =>
    request<Assignment>("POST", "/api/assignments", { teacherName, title }),
  listTeacherAssignments: (teacher: string) =>
    request<Assignment[]>("GET", `/api/assignments?teacher=${enc(teacher)}`),
  addQuestion: (assignmentId: string, prompt: string) =>
    request<Question>("POST", `/api/assignments/${enc(assignmentId)}/questions`, { prompt }),
  generateRubric: (questionId: string) =>
    request<{ rubric: Rubric }>("POST", `/api/questions/${enc(questionId)}/generate-rubric`),
  updateQuestion: (questionId: string, prompt: string, rubric: Rubric) =>
    request<Question>("PUT", `/api/questions/${enc(questionId)}`, { prompt, rubric }),
  publish: (assignmentId: string) =>
    request<Assignment>("POST", `/api/assignments/${enc(assignmentId)}/publish`),
  getReport: (assignmentId: string) =>
    request<Report>("GET", `/api/assignments/${enc(assignmentId)}/report`),
  overrideScore: (submissionId: string, score: number) =>
    request<unknown>("PUT", `/api/submissions/${enc(submissionId)}/score`, { score }),

  // Student
  join: (accessCode: string, studentName: string) =>
    request<StudentAssignmentView>("POST", "/api/assignments/join", { accessCode, studentName }),
  listStudentAssignments: (name: string) =>
    request<AssignmentSummary[]>("GET", `/api/students/${enc(name)}/assignments`),
  getStudentAssignment: (name: string, assignmentId: string) =>
    request<StudentAssignmentView>("GET", `/api/students/${enc(name)}/assignments/${enc(assignmentId)}`),
  submitWork: (submissionId: string, imageBase64: string) =>
    request<SubmissionView>("POST", `/api/submissions/${enc(submissionId)}`, { imageBase64 }),
  pollSubmission: (submissionId: string) =>
    request<SubmissionView>("GET", `/api/submissions/${enc(submissionId)}`)
}
