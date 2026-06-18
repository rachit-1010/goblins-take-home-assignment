-- 0002: one submission per (question, student).
-- Enforces one-shot submissions and makes student enrollment idempotent:
-- re-joining an assignment can INSERT ... ON CONFLICT DO NOTHING safely.

ALTER TABLE submission
  ADD CONSTRAINT submission_question_student_key UNIQUE (question_id, student_name);
