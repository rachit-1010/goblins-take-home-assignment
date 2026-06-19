import { useNavigate } from "react-router-dom"
import { GoblinsCTA } from "../components/GoblinsCTA"

/**
 * Entry point: choose teacher or student. No login — each path collects a name
 * on the next screen (NameGate). Also surfaces the growth CTA to Goblins.
 */
export function LandingPage() {
  const navigate = useNavigate()
  return (
    <div className="page col" style={{ alignItems: "center", textAlign: "center", gap: 28 }}>
      <div style={{ marginTop: "8vh" }}>
        <div style={{ fontSize: "3rem" }}>👹</div>
        <h1 style={{ fontSize: "2.4rem" }}>Goblins Auto-Grader</h1>
        <p className="muted" style={{ maxWidth: 460 }}>
          Hand out problems, let students show their work on a whiteboard, and get them graded
          automatically. Less time grading, more time teaching.
        </p>
      </div>

      <div className="row" style={{ gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
        <button className="btn btn-primary btn-lg" onClick={() => navigate("/teacher")}>
          I&apos;m a teacher
        </button>
        <button className="btn btn-lg" onClick={() => navigate("/student")}>
          I&apos;m a student
        </button>
      </div>

      <div style={{ marginTop: 24 }}>
        <GoblinsCTA message="Explore the full Goblins experience" />
      </div>
    </div>
  )
}
