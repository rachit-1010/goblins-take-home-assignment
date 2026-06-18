-- 0001_init: core schema for the Goblins auto-grader.
-- Three tables, no teacher/student tables (names are columns; see product.md §5).
-- gen_random_uuid() is built into Postgres core (>= 13), so no extension needed.

CREATE TABLE assignment (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_name text        NOT NULL,
  access_code  text        NOT NULL UNIQUE,
  title        text        NOT NULL,
  published_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE question (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid        NOT NULL REFERENCES assignment(id) ON DELETE CASCADE,
  prompt        text        NOT NULL,
  rubric        jsonb       NOT NULL DEFAULT '[]'::jsonb,
  "order"       integer     NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE submission (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id   uuid        NOT NULL REFERENCES question(id) ON DELETE CASCADE,
  student_name  text        NOT NULL,
  status        text        NOT NULL DEFAULT 'not_started',
  image         bytea,
  score         double precision,
  reasoning     text,
  confidence    double precision,
  teacher_score double precision,
  error         text,
  attempts      integer     NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Serves the worker's queue-claim query: find the oldest `pending` rows fast.
CREATE INDEX submission_status_created_at_idx ON submission (status, created_at);

-- A student appears in an assignment via their submissions; this serves the
-- "log in as student by name" lookup.
CREATE INDEX submission_student_name_idx ON submission (student_name);

CREATE INDEX question_assignment_id_idx ON question (assignment_id);
