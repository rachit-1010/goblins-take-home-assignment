import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ApiError, api, type Rubric } from "../../api/client"
import { Spinner } from "../../components/Spinner"

interface EditableQuestion {
  id: string
  prompt: string
  rubric: Rubric
}

/**
 * Edit an assignment: add questions, generate/edit rubrics, then publish.
 * Loads via the report endpoint (which already returns the assignment + its
 * questions), so no separate "get assignment" endpoint is needed. Publishing
 * locks editing and reveals the share link.
 */
export function AssignmentEditor() {
  const { assignmentId } = useParams<{ assignmentId: string }>()
  const [title, setTitle] = useState("")
  const [accessCode, setAccessCode] = useState("")
  const [publishedAt, setPublishedAt] = useState<string | null>(null)
  const [questions, setQuestions] = useState<EditableQuestion[]>([])
  const [newPrompt, setNewPrompt] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const published = publishedAt !== null

  const load = useCallback(async () => {
    if (!assignmentId) return
    const report = await api.getReport(assignmentId)
    setTitle(report.assignment.title)
    setAccessCode(report.assignment.accessCode)
    setPublishedAt(report.assignment.publishedAt)
    setQuestions(report.questions.map((q) => ({ id: q.id, prompt: q.prompt, rubric: q.rubric })))
    setLoading(false)
  }, [assignmentId])

  useEffect(() => {
    load()
  }, [load])

  const addQuestion = async () => {
    if (!assignmentId || !newPrompt.trim()) return
    await api.addQuestion(assignmentId, newPrompt.trim())
    setNewPrompt("")
    await load()
  }

  const generateRubric = async (questionId: string) => {
    const { rubric } = await api.generateRubric(questionId)
    setQuestions((qs) => qs.map((q) => (q.id === questionId ? { ...q, rubric } : q)))
  }

  const saveQuestion = async (q: EditableQuestion) => {
    await api.updateQuestion(q.id, q.prompt, q.rubric)
  }

  const publish = async () => {
    if (!assignmentId) return
    setError(null)
    try {
      const assignment = await api.publish(assignmentId)
      setPublishedAt(assignment.publishedAt)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not publish")
    }
  }

  const patchQuestion = (id: string, patch: Partial<EditableQuestion>) =>
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...patch } : q)))

  if (loading) {
    return (
      <div className="page">
        <Spinner label="Loading assignment…" />
      </div>
    )
  }

  const shareLink = `${window.location.origin}/join/${accessCode}`

  return (
    <div className="page col" style={{ gap: 20 }}>
      <div className="row spread">
        <Link to="/teacher" className="btn btn-ghost">
          ← All assignments
        </Link>
        <Link to={`/teacher/a/${assignmentId}/report`} className="btn">
          View report
        </Link>
      </div>

      <div>
        <h1>{title}</h1>
        {published ? (
          <span className="badge badge-success">Published</span>
        ) : (
          <span className="badge">Draft — editable</span>
        )}
      </div>

      {published && (
        <div className="card col">
          <strong>Share with your class</strong>
          <p className="muted">Students open this link (or enter the code) and join with their name.</p>
          <div className="row spread">
            <span className="mono">{shareLink}</span>
            <button className="btn" onClick={() => navigator.clipboard?.writeText(shareLink)}>
              Copy link
            </button>
          </div>
          <div className="row">
            Access code: <span className="mono badge">{accessCode}</span>
          </div>
        </div>
      )}

      <div className="col">
        {questions.map((q, i) => (
          <div key={q.id} className="card col">
            <label className="label">Question {i + 1}</label>
            <textarea
              className="textarea"
              rows={2}
              value={q.prompt}
              readOnly={published}
              onChange={(e) => patchQuestion(q.id, { prompt: e.target.value })}
            />

            <label className="label">Rubric</label>
            {q.rubric.length === 0 && <p className="muted">No rubric yet — generate one or add criteria.</p>}
            {q.rubric.map((c, ci) => (
              <div key={ci} className="row">
                <input
                  className="input"
                  value={c.text}
                  readOnly={published}
                  onChange={(e) => {
                    const rubric = q.rubric.map((x, xi) => (xi === ci ? { ...x, text: e.target.value } : x))
                    patchQuestion(q.id, { rubric })
                  }}
                />
                <input
                  className="input"
                  type="number"
                  style={{ width: 90 }}
                  value={c.points}
                  readOnly={published}
                  onChange={(e) => {
                    const rubric = q.rubric.map((x, xi) =>
                      xi === ci ? { ...x, points: Number(e.target.value) } : x
                    )
                    patchQuestion(q.id, { rubric })
                  }}
                />
                {!published && (
                  <button
                    className="btn btn-ghost"
                    onClick={() => patchQuestion(q.id, { rubric: q.rubric.filter((_, xi) => xi !== ci) })}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}

            {!published && (
              <div className="row" style={{ flexWrap: "wrap" }}>
                <button
                  className="btn"
                  onClick={() => patchQuestion(q.id, { rubric: [...q.rubric, { text: "", points: 5 }] })}
                >
                  + Criterion
                </button>
                <button className="btn" onClick={() => generateRubric(q.id)}>
                  ✨ Generate rubric
                </button>
                <button className="btn btn-primary" onClick={() => saveQuestion(q)}>
                  Save
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {!published && (
        <>
          <div className="card col">
            <label className="label">Add a question</label>
            <textarea
              className="textarea"
              rows={2}
              placeholder="e.g. What is 1/2 + 1/4? Show your working."
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
            />
            <button className="btn" onClick={addQuestion} disabled={!newPrompt.trim()}>
              + Add question
            </button>
          </div>

          {error && <div className="card" style={{ borderColor: "var(--g-danger)" }}>{error}</div>}

          <button className="btn btn-primary btn-lg" onClick={publish} disabled={questions.length === 0}>
            Publish &amp; get share link
          </button>
          <p className="muted">Once published, the rubric locks so grading stays consistent.</p>
        </>
      )}
    </div>
  )
}
