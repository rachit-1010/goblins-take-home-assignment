import { Data } from "effect"

/**
 * Typed domain errors raised by the service layer. The HTTP layer maps each tag
 * to a status code (see api http/errors.ts), so business rules stay expressed
 * in the type-safe error channel rather than as ad-hoc thrown values.
 */

/** A referenced entity (assignment, question, submission) does not exist. */
export class NotFoundError extends Data.TaggedError("NotFoundError")<{
  readonly entity: string
  readonly id: string
}> {}

/** The request conflicts with current state (e.g. re-submitting, publishing an empty assignment). */
export class ConflictError extends Data.TaggedError("ConflictError")<{
  readonly reason: string
}> {}

/** The request is structurally valid but breaks a business rule. */
export class ValidationError extends Data.TaggedError("ValidationError")<{
  readonly reason: string
}> {}
