# Product Vision — Goblins Auto-Grader

> Source-of-truth vision document. Changes require the owner's explicit sign-off.

## 1. Context

Goblins is an edtech product with exceptional retention (up to 82% D90). The bottleneck is **activation** — getting teachers past the friction of creating a first assignment. The strategy is a **growth product**: something given away generously, valuable enough to build habit on its own, discoverable and share-worthy, and one click away from the full Goblins experience.

**The bet: an auto-grader.** Same Goblins whiteboard experience and analytics, but with real-time feedback turned *off*. Teachers spend enormous time grading; nothing like this exists in the market. Even with feedback off, it should keep teachers coming back — and funnel them into the core product.

This document defines the **minimal slice worth shipping** for that auto-grader: the least we can build that a real teacher would enjoy using, while still inspiring the love of learning for students.

## 2. Goal & Intended Outcome

A working, publicly hosted web app where:

- A teacher creates a math assignment and shares it via a link + access code.
- A grading rubric is generated per question and is editable until the assignment is published.
- Each student solves problems on a full-screen whiteboard and submits handwritten work.
- Work is graded by a multimodal model; the student sees only their score, then moves on.
- The teacher gets a report of every student's progress and grades, can override any grade, and is nudged toward the full Goblins experience.
- Everything persists across devices, keyed only by name.

## 3. Scope

### In scope
- No auth. Identity = **name only** (see §4).
- Teacher: create assignment, add any number of questions, auto-generate + edit rubric, publish, share link + access code, view report, **manually override any grade**.
- Student: join via link/code, solve on full-screen whiteboard, submit, see score, continue.
- Multimodal grading of handwritten work against a per-question rubric.
- **Confidence score** per grade, used as a triage signal (§6.4).
- **Growth CTAs** to the full Goblins product throughout (§6.5).
- Persistence in Postgres; return on any device by name.

### Out of scope (deferred — explicitly not built)
- Email / OAuth / any real authentication.
- Sample / demo assignment (cut for now; may add later).
- Multiple subjects (math only).
- Model-accuracy tuning or experiments (the *infra* side proves the pipeline; product side just uses a capable multimodal model).
- Rich analytics dashboards (that's the paid Goblins hook).
- Student-facing feedback/coaching (real-time feedback is deliberately off).
- Retry / resubmission (one shot per problem).
- Per-criterion stored scores (one total score + reasoning; see §5).

## 4. Identity & Access Model

**Name is the only identity.** The landing page shows two buttons: **Login as teacher** and **Login as student**. Either prompts for a name.

- **Teacher**, after entering name → sees the assignments they created (`assignment.teacher_name = name`).
- **Student**, after entering name → sees the assignments they've joined (derived from their submissions; see below).

**Joining an assignment.** A teacher shares a **link containing an access code**. A student opens the link (or enters the code), which enrolls them: we create one `submission` row per question for that `student_name` with `status = not_started`. The student's home list is then derived as the distinct assignments across their submissions — which is what makes "return on another device, by name" work with no enrollment table.

### Known, accepted limitation
Two people with the same name share data (no disambiguation). This is a deliberate trade-off: adding a PIN would force the demo user to remember a code to fetch their data on another device, defeating the "just your name" simplicity. **Stated as a known limitation, not a bug.**

## 5. Data Model

Three core tables. **No** separate teacher or student tables — names are columns. Every table has `created_at` and `updated_at`.

**`assignment`**
- `id`
- `teacher_name`
- `access_code` (encoded in the share link)
- `title`
- `published_at` (null until published; rubric locks on publish)
- `created_at`, `updated_at`

**`question`**
- `id`
- `assignment_id`
- `prompt`
- `rubric` — JSON **array** of `{ text, points }` criteria. Total points = sum of `points`.
- `order`
- `created_at`, `updated_at`

A teacher adds as many questions as they want, one click each.

**`submission`** (result is unwrapped into columns, not a JSON blob)
- `id`
- `question_id`
- `student_name`
- `status` — `not_started → pending → grading → graded / failed`
- `image` (bytea — the whiteboard PNG; null until submit)
- `score` (LLM total score; null until graded)
- `reasoning` (text; the model folds per-criterion thinking here)
- `confidence` (numeric; triage signal)
- `teacher_score` (nullable — manual override; null = not overridden)
- `error` (nullable; populated on `failed`)
- `attempts` (int; retry/backoff bookkeeping)
- `created_at`, `updated_at`

**Effective score** shown to the teacher = `coalesce(teacher_score, score)`. Keeping the model score and the override in separate columns lets the teacher see both and revert by clearing the override.

> The detailed lifecycle of `pending` vs `grading` and the queue mechanics live in [infra.md](infra.md).

## 6. Core Features

### 6.1 Teacher: create & publish
- Create an assignment, add questions one at a time.
- For each question, the model **auto-generates a rubric** (array of `{ text, points }`), which the teacher can edit freely.
- **Publish** finalizes the assignment: rubric becomes immutable, share link + access code become active.

### 6.2 Student: solve on the whiteboard
- The whiteboard is the **full-screen background of the app**.
- **Question pinned at the top**, action buttons at the bottom.
- Tools: **pen, eraser, clear, undo**. **Single black color** (no color picker).
- One shot per problem — no retry. On submit, the canvas is exported to PNG and sent to the pipeline.
- The student sees **only their score** (real-time feedback is off), then continues to the next problem until the assignment is complete.

### 6.3 Grading
- Each submission is graded **asynchronously** by a **multimodal model** against the question's rubric (the model receives the handwritten image + rubric).
- The model returns a **single total score** (out of summed points), a **reasoning** string, and a **confidence** value.
- Grading is queue-backed and spike-tolerant; see [infra.md](infra.md).

### 6.4 Confidence as a triage signal
The model returns a confidence score per grade. The teacher report **flags low-confidence grades as "needs review,"** turning "cheaper model = less accurate" from a risk into a designed-for workflow.

> **Honesty note (kept in the UI/copy intent):** LLM self-reported confidence is *not* well-calibrated. We use it strictly as a triage/sort signal to direct teacher attention — never as ground truth. We are not building a calibration system.

### 6.5 Teacher report & manual override
- Per-student, per-question progress and grades.
- Shows the **student's actual whiteboard work** (the stored PNG), the model score, reasoning, and confidence.
- The teacher can **manually override any score** (`teacher_score`); the effective grade updates accordingly and the override is reversible.

### 6.6 Growth CTAs (a MUST — this is a growth product)
The path to the full Goblins experience must be obvious and one click away. Place CTAs to `goblinsapp.com`:
- On the **landing page**.
- On the **post-submission** screen for students.
- In the **teacher report** — e.g. *"Unlock deeper analytics with the full Goblins experience."*

CTAs should feel generous and inviting, not like a paywall.

## 7. Frontend Engineering Requirements

- **Production-grade structure**, following [CLAUDE.md](CLAUDE.md): single-responsibility files, decoupled data/logic/presentation, DRY (reuse before adding), bouncer-pattern early returns, descriptive names, "why" comments, block docs on exported functions, surgical edits.
- **Separate theme palette file.** All colors live in one dedicated palette/theme file the owner can edit later to restyle the app. No hard-coded color literals scattered through components — components consume palette tokens.
- Whiteboard rendering must be smooth and full-screen; the canvas is the app background.
- Stack per the agreed decision: **React + Vite SPA** talking to the Effect API.

## 8. Success Criteria (product side)

A real teacher can, in one sitting and with only their name: create an assignment, get + tweak rubrics, publish, share a link, watch grades come in, fix any grade they disagree with, and feel pulled toward the full Goblins product — while a student can join by name on any device, solve on a delightful full-screen whiteboard, and get their score.
