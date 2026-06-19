import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { api, type Assignment } from "../../api/client"
import { NameGate } from "../../components/NameGate"
import { Spinner } from "../../components/Spinner"
import { clearTeacherName } from "../../lib/identity"

/** Teacher home: list your assignments and create a new one. */
export function TeacherDashboard() {
  return <NameGate role="teacher">{(name) => <TeacherHome name={name} />}</NameGate>
}

function TeacherHome({ name }: { name: string }) {
  const navigate = useNavigate()
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [title, setTitle] = useState("")
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    api.listTeacherAssignments(name).then(setAssignments).finally(() => setLoading(false))
  }, [name])

  const signOut = () => {
    clearTeacherName()
    navigate("/")
  }

  const create = async () => {
    setCreating(true)
    try {
      const assignment = await api.createAssignment(name, title.trim() || "Untitled assignment")
      navigate(`/teacher/a/${assignment.id}`)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="page col" style={{ gap: 24 }}>
      <div className="row spread">
        <Link to="/" className="btn btn-ghost">
          ← Goblins
        </Link>
        <div className="col" style={{ gap: 0, alignItems: "flex-end" }}>
          <span className="muted">Signed in as {name}</span>
          <button className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: "0.85rem" }} onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>

      <div>
        <h1>Your assignments</h1>
        <p className="muted">Create an assignment, generate a rubric, and share it with your class.</p>
      </div>

      <div className="card col">
        <label className="label">New assignment</label>
        <div className="row">
          <input
            className="input"
            placeholder="e.g. Fractions warm-up"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create()}
          />
          <button className="btn btn-primary" onClick={create} disabled={creating}>
            Create
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading…" />
      ) : assignments.length === 0 ? (
        <p className="muted">No assignments yet — create your first one above.</p>
      ) : (
        <div className="col">
          {assignments.map((a) => (
            <div key={a.id} className="card row spread">
              <div>
                <strong>{a.title}</strong>{" "}
                {a.publishedAt ? (
                  <span className="badge badge-success">Published</span>
                ) : (
                  <span className="badge">Draft</span>
                )}
                <div className="muted mono" style={{ fontSize: "0.85rem" }}>
                  Code: {a.accessCode}
                </div>
              </div>
              <div className="row">
                <Link to={`/teacher/a/${a.id}`} className="btn">
                  Edit
                </Link>
                <Link to={`/teacher/a/${a.id}/report`} className="btn">
                  Report
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
