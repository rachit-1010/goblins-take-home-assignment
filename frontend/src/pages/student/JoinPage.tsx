import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ApiError, api } from "../../api/client"
import { NameGate } from "../../components/NameGate"
import { Spinner } from "../../components/Spinner"

/**
 * Shared-link entry point: /join/:code. Collects the student's name, then joins
 * the assignment for that code and forwards to the solve page.
 */
export function JoinPage() {
  const { code } = useParams<{ code: string }>()
  return <NameGate role="student">{(name) => <AutoJoin code={code ?? ""} name={name} />}</NameGate>
}

function AutoJoin({ code, name }: { code: string; name: string }) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    // Guard against StrictMode's double-invoke so we only join once.
    if (started.current) return
    started.current = true
    api
      .join(code.toUpperCase(), name)
      .then((view) => navigate(`/student/a/${view.assignment.id}`, { replace: true }))
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not join"))
  }, [code, name, navigate])

  return (
    <div className="page">
      {error ? (
        <div className="card col">
          <strong>Couldn&apos;t join</strong>
          <p className="muted">{error}</p>
          <Link to="/student" className="btn">
            Go to your assignments
          </Link>
        </div>
      ) : (
        <Spinner label={`Joining as ${name}…`} />
      )}
    </div>
  )
}
