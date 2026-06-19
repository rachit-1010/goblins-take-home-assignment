/*
 * Name-only identity, persisted in localStorage. There is no auth; the name is
 * the identity (see product.md). Teacher and student names are stored
 * separately so one device can act as both. The DB remains the source of truth,
 * so a different device just re-enters the same name.
 */

const TEACHER_KEY = "goblins.teacherName"
const STUDENT_KEY = "goblins.studentName"

export const getTeacherName = (): string | null => localStorage.getItem(TEACHER_KEY)
export const setTeacherName = (name: string): void => localStorage.setItem(TEACHER_KEY, name)

export const getStudentName = (): string | null => localStorage.getItem(STUDENT_KEY)
export const setStudentName = (name: string): void => localStorage.setItem(STUDENT_KEY, name)

export const clearTeacherName = (): void => localStorage.removeItem(TEACHER_KEY)
export const clearStudentName = (): void => localStorage.removeItem(STUDENT_KEY)
