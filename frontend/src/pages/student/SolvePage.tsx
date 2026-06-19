import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ApiError, type StudentAssignmentView, api } from "../../api/client"
import { GoblinsCTA } from "../../components/GoblinsCTA"
import { NameGate } from "../../components/NameGate"
import { Spinner } from "../../components/Spinner"
import { Whiteboard } from "../../whiteboard/Whiteboard"

/** Solve an assignment: draw on the whiteboard, submit, see the score, repeat. */
export function SolvePage() {
  const { assignmentId } = useParams<{ assignmentId: string }>()
  return <NameGate role="student">{(name) => <Solve name={name} assignmentId={assignmentId ?? ""} />}</NameGate>
}

type Phase = "loading" | "draw" | "grading" | "score" | "done"

// Poll the submission until it's graded/failed (~every 1.2s, capped).
const pollUntilDone = async (submissionId: string) => {
  for (let i = 0; i < 40; i++) {
    const s = await api.pollSubmission(submissionId)
    if (s.status === "graded" || s.status === "failed") return s
    await new Promise((r) => setTimeout(r, 1200))
  }
  return api.pollSubmission(submissionId)
}

function Solve({ name, assignmentId }: { name: string; assignmentId: string }) {
  const [view, setView] = useState<StudentAssignmentView | null>(null)
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>("loading")
  const [score, setScore] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .getStudentAssignment(name, assignmentId)
      .then((v) => {
        setView(v)
        const firstUnsolved = v.questions.findIndex((q) => q.status !== "graded")
        if (firstUnsolved === -1) {
          setPhase("done")
        } else {
          setIndex(firstUnsolved)
          setPhase("draw")
        }
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load assignment"))
  }, [name, assignmentId])

  const handleSubmit = async (imageDataUrl: string) => {
    const question = view?.questions[index]
    if (!question?.submissionId) {
      setError("This question has no submission slot.")
      return
    }
    setPhase("grading")
    try {
      try {
        await api.submitWork(question.submissionId, imageDataUrl)
      } catch (e) {
        // Already submitted (one-shot) — just poll the existing result.
        if (!(e instanceof ApiError && e.status === 409)) throw e
      }
      const result = await pollUntilDone(question.submissionId)
      setScore(result.score)
      setPhase("score")
    } catch {
      setError("Something went wrong while grading. Please try again.")
      setPhase("draw")
    }
  }

  const next = () => {
    setScore(null)
    if (view && index + 1 < view.questions.length) {
      setIndex(index + 1)
      setPhase("draw")
    } else {
      setPhase("done")
    }
  }

  if (phase === "loading") {
    return (
      <div className="page">
        <Spinner label="Loading…" />
      </div>
    )
  }

  if (phase === "done" || !view) {
    return (
      <div className="page col" style={{ alignItems: "center", textAlign: "center", gap: 20, marginTop: "12vh" }}>
        <div style={{ fontSize: "3rem" }}>🎉</div>
        <h1>All done!</h1>
        <p className="muted">Nice work, {name}. You&apos;ve finished this assignment.</p>
        <GoblinsCTA message="Keep learning with the full Goblins experience" />
        <Link to="/student" className="btn btn-ghost">
          Back to my assignments
        </Link>
      </div>
    )
  }

  const question = view.questions[index]!
  return (
    <>
      <Whiteboard
        key={index}
        questionText={question.prompt}
        questionNumber={index + 1}
        total={view.questions.length}
        submitting={phase !== "draw"}
        onSubmit={handleSubmit}
      />

      {phase === "grading" && (
        <div className="overlay">
          <div className="card col" style={{ alignItems: "center" }}>
            <Spinner />
            <strong>Grading your work…</strong>
          </div>
        </div>
      )}

      {phase === "score" && (
        <div className="overlay">
          <div className="card col" style={{ alignItems: "center", textAlign: "center", minWidth: 280 }}>
            {score === null ? (
              <>
                <h2>Couldn&apos;t grade this one</h2>
                <p className="muted">Let&apos;s move on.</p>
              </>
            ) : (
              <>
                <div className="muted">Your score</div>
                <div style={{ fontSize: "3rem", fontWeight: 800, color: "var(--g-primary)" }}>{score}</div>
              </>
            )}
            <button className="btn btn-primary btn-lg" onClick={next}>
              {index + 1 < view.questions.length ? "Next question →" : "Finish"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="overlay">
          <div className="card col" style={{ alignItems: "center" }}>
            <p>{error}</p>
            <button className="btn" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  )
}
