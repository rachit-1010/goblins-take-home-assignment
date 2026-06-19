import { type ReactNode, useState } from "react"
import { getStudentName, getTeacherName, setStudentName, setTeacherName } from "../lib/identity"

/**
 * Gates a page behind a name. If no name is stored for this role, shows a
 * single-field form; once entered (and persisted to localStorage), renders the
 * children with the name. This is the whole "auth" model — name only.
 */
export function NameGate({
  role,
  children
}: {
  role: "teacher" | "student"
  children: (name: string) => ReactNode
}) {
  const read = role === "teacher" ? getTeacherName : getStudentName
  const write = role === "teacher" ? setTeacherName : setStudentName

  const [name, setName] = useState<string | null>(read())
  const [draft, setDraft] = useState("")

  if (name) return <>{children(name)}</>

  const submit = () => {
    const trimmed = draft.trim()
    if (!trimmed) return
    write(trimmed)
    setName(trimmed)
  }

  return (
    <div className="page">
      <div className="card col" style={{ maxWidth: 420, margin: "10vh auto 0" }}>
        <h2>Welcome, {role}!</h2>
        <p className="muted">Enter your name to continue. We use it to find your work — no password needed.</p>
        <input
          className="input"
          placeholder="Your name"
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        <button className="btn btn-primary" onClick={submit} disabled={!draft.trim()}>
          Continue
        </button>
      </div>
    </div>
  )
}
