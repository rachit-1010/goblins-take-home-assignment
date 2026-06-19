import { useEffect, useRef, useState } from "react"

/**
 * Full-screen whiteboard: a white canvas the student draws their working on.
 * Tools: pen, eraser, undo, clear. The eraser draws white strokes (rather than
 * destination-out) so the exported PNG keeps a white background for grading.
 * Undo is a snapshot stack pushed at the start of each stroke. Pointer events
 * support both mouse and touch (tablets).
 *
 * Layout: question pinned to the top bar, tools + submit in the bottom bar,
 * canvas filling everything behind them (product.md §6.2).
 */

const PEN_WIDTH = 3
const ERASER_WIDTH = 28

export function Whiteboard({
  questionText,
  questionNumber,
  total,
  submitting,
  onSubmit
}: {
  questionText: string
  questionNumber: number
  total: number
  submitting: boolean
  onSubmit: (imageDataUrl: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const undoStack = useRef<ImageData[]>([])
  const [tool, setTool] = useState<"pen" | "eraser">("pen")
  const toolRef = useRef(tool)
  toolRef.current = tool

  // Size the canvas to its display box at device resolution, and start white.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.floor(rect.width * dpr)
    canvas.height = Math.floor(rect.height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, rect.width, rect.height)
    undoStack.current = []
  }, [questionNumber])

  const pointFromEvent = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    // Snapshot before the stroke so undo can revert exactly this stroke.
    undoStack.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    canvas.setPointerCapture(e.pointerId)
    drawing.current = true
    const { x, y } = pointFromEvent(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drawing.current) return
    const ctx = canvasRef.current?.getContext("2d")
    if (!ctx) return
    const { x, y } = pointFromEvent(e)
    ctx.strokeStyle = toolRef.current === "eraser" ? "#ffffff" : "#111111"
    ctx.lineWidth = toolRef.current === "eraser" ? ERASER_WIDTH : PEN_WIDTH
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const onPointerUp = () => {
    drawing.current = false
  }

  const undo = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    const prev = undoStack.current.pop()
    if (canvas && ctx && prev) ctx.putImageData(prev, 0, 0)
  }

  const clear = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const rect = canvas.getBoundingClientRect()
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, rect.width, rect.height)
    undoStack.current = []
  }

  const submit = () => {
    const canvas = canvasRef.current
    if (canvas) onSubmit(canvas.toDataURL("image/png"))
  }

  return (
    <div className="wb-root">
      <div className="wb-topbar">
        <span className="muted">
          Question {questionNumber} of {total}
        </span>
        <h2 style={{ margin: "4px 0 0" }}>{questionText}</h2>
      </div>

      <canvas
        ref={canvasRef}
        className="wb-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      />

      <div className="wb-bottombar">
        <div className="row">
          <button className={`btn ${tool === "pen" ? "btn-primary" : ""}`} onClick={() => setTool("pen")}>
            ✏️ Pen
          </button>
          <button className={`btn ${tool === "eraser" ? "btn-primary" : ""}`} onClick={() => setTool("eraser")}>
            🧽 Eraser
          </button>
          <button className="btn" onClick={undo}>
            ↩ Undo
          </button>
          <button className="btn" onClick={clear}>
            Clear
          </button>
        </div>
        <button className="btn btn-accent btn-lg" onClick={submit} disabled={submitting}>
          {submitting ? "Submitting…" : "Submit answer"}
        </button>
      </div>
    </div>
  )
}
