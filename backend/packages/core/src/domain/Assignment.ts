import { Schema } from "effect"

/**
 * A teacher-created assignment. `teacherName` is the only owner identity (no
 * auth; see product.md §4). `accessCode` is encoded in the share link students
 * use to join. `publishedAt` is null until published; publishing locks the
 * rubric. Timestamps are returned as JS Dates by the Postgres driver.
 */
export const Assignment = Schema.Struct({
  id: Schema.UUID,
  teacherName: Schema.String,
  accessCode: Schema.String,
  title: Schema.String,
  publishedAt: Schema.NullOr(Schema.DateFromSelf),
  createdAt: Schema.DateFromSelf,
  updatedAt: Schema.DateFromSelf
})
export type Assignment = typeof Assignment.Type
