// Public surface of @goblins/core: configuration, domain schemas, the database
// layer, repositories (data access), and the grading model-client abstraction.
// Services import everything they need from this single entry point.

export * from "./config/AppConfig"

export * from "./domain/Assignment"
export * from "./domain/errors"
export * from "./domain/Grade"
export * from "./domain/GradingJob"
export * from "./domain/Question"
export * from "./domain/Rubric"
export * from "./domain/Submission"
export * from "./domain/SubmissionStatus"

export * from "./db/Database"

export * from "./repositories/AssignmentRepository"
export * from "./repositories/LoadTestRepository"
export * from "./repositories/QuestionRepository"
export * from "./repositories/SubmissionRepository"

export * from "./grading/ModelClient"
export * from "./grading/ModelClientLive"
export * from "./grading/RubricGenerator"

export * from "./services/AssignmentService"
export * from "./services/StudentService"
export * from "./services/SubmissionService"
