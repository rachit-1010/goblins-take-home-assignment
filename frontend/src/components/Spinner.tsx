/** Small loading indicator, used while grading and during fetches. */
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="row" style={{ gap: 12 }}>
      <div className="spinner" />
      {label ? <span className="muted">{label}</span> : null}
    </div>
  )
}
