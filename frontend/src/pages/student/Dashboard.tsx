import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ApiError, type AssignmentSummary, api } from "../../api/client"
import { NameGate } from "../../components/NameGate"
import { clearStudentName } from "../../lib/identity"

/** Student home: join an assignment by code, and see ones already joined. */
export function StudentDashboard() {
  return <NameGate role="student">{(name) => <StudentHome name={name} />}</NameGate>
}

function StudentHome({ name }: { name: string }) {
  const navigate = useNavigate()
  const [items, setItems] = useState<AssignmentSummary[]>([])
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listStudentAssignments(name).then(setItems)
  }, [name])

  const signOut = () => {
    clearStudentName()
    navigate("/")
  }

  const join = async () => {
    setError(null)
    try {
      const view = await api.join(code.trim().toUpperCase(), name)
      navigate(`/student/a/${view.assignment.id}`)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not join")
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
        <h1>Join an assignment</h1>
        <p className="muted">Enter the class code your teacher gave you.</p>
      </div>

      <div className="card col">
        <div className="row">
          <input
            className="input mono"
            placeholder="CODE"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && join()}
          />
          <button className="btn btn-primary" onClick={join} disabled={!code.trim()}>
            Join
          </button>
        </div>
        {error && <span style={{ color: "var(--g-danger)" }}>{error}</span>}
      </div>

      {items.length > 0 && (
        <div className="col">
          <h2>Your assignments</h2>
          {items.map((a) => (
            <Link key={a.id} to={`/student/a/${a.id}`} className="card row spread" style={{ textDecoration: "none", color: "inherit" }}>
              <strong>{a.title}</strong>
              <span className="btn btn-primary">Open →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
