import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { type Report as ReportData, api } from "../../api/client"
import { GoblinsCTA } from "../../components/GoblinsCTA"
import { Spinner } from "../../components/Spinner"

/**
 * Teacher report: each question with per-student grades, the effective score
 * (teacher override wins), a "needs review" flag for low-confidence grades, and
 * an inline override. Includes the deeper-analytics growth CTA.
 */
export function Report() {
  const { assignmentId } = useParams<{ assignmentId: string }>()
  const [report, setReport] = useState<ReportData | null>(null)

  const load = useCallback(async () => {
    if (assignmentId) setReport(await api.getReport(assignmentId))
  }, [assignmentId])

  useEffect(() => {
    load()
  }, [load])

  if (!report) {
    return (
      <div className="page">
        <Spinner label="Loading report…" />
      </div>
    )
  }

  return (
    <div className="page col" style={{ gap: 20 }}>
      <div className="row spread">
        <Link to={`/teacher/a/${assignmentId}`} className="btn btn-ghost">
          ← Edit assignment
        </Link>
        <button className="btn" onClick={load}>
          Refresh
        </button>
      </div>

      <h1>{report.assignment.title} — grades</h1>

      {report.questions.map((q, i) => (
        <div key={q.id} className="card col">
          <strong>
            Question {i + 1}: {q.prompt}
          </strong>
          {q.submissions.length === 0 ? (
            <p className="muted">No submissions yet.</p>
          ) : (
            q.submissions.map((s) => <SubmissionRow key={s.id} submission={s} onChanged={load} />)
          )}
        </div>
      ))}

      <div className="card col" style={{ alignItems: "flex-start" }}>
        <strong>Want the full picture?</strong>
        <p className="muted">
          See mastery trends, per-student growth, and live feedback in the full Goblins experience.
        </p>
        <GoblinsCTA message="Unlock deeper analytics with Goblins" />
      </div>
    </div>
  )
}

function SubmissionRow({
  submission,
  onChanged
}: {
  submission: ReportData["questions"][number]["submissions"][number]
  onChanged: () => void
}) {
  const [draft, setDraft] = useState<string>(submission.effectiveScore?.toString() ?? "")
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const score = Number(draft)
    if (Number.isNaN(score)) return
    setSaving(true)
    try {
      await api.overrideScore(submission.id, score)
      onChanged()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="row spread" style={{ borderTop: "1px solid var(--g-border)", paddingTop: 10 }}>
      <div>
        <strong>{submission.studentName}</strong>{" "}
        {submission.status !== "graded" ? (
          <span className="badge">{submission.status}</span>
        ) : submission.needsReview ? (
          <span className="badge badge-warn">needs review</span>
        ) : (
          <span className="badge badge-success">graded</span>
        )}
        <div className="muted" style={{ fontSize: "0.85rem" }}>
          model: {submission.modelScore ?? "—"}
          {submission.teacherScore !== null ? ` · override: ${submission.teacherScore}` : ""}
          {submission.confidence !== null ? ` · confidence: ${Math.round(submission.confidence * 100)}%` : ""}
        </div>
      </div>
      <div className="row">
        <input
          className="input"
          type="number"
          style={{ width: 90 }}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={submission.status !== "graded"}
        />
        <button
          className="btn"
          onClick={save}
          disabled={saving || submission.status !== "graded"}
        >
          Override
        </button>
      </div>
    </div>
  )
}
