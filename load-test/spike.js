import { check, sleep } from "k6"
import { SharedArray } from "k6/data"
import exec from "k6/execution"
import http from "k6/http"
import { Rate, Trend } from "k6/metrics"

/*
 * Goblins grading pipeline — testing-day spike load test.
 *
 * Models a class working through an assignment within one window: submissions
 * arrive in a burst, then we follow each one to a grade (as a real student
 * client would poll). Drives the real /api/submissions path against the mock
 * model, so it costs $0 and is fully repeatable.
 *
 * Prereq: run `pnpm seed:load` in backend/ to create submissions.json.
 * Run:    k6 run load-test/spike.js   (override API_BASE / rate via env)
 */

const BASE = __ENV.API_BASE || "http://localhost:3000"

// Submission ids to drive, produced by the seed script.
const data = new SharedArray("submissions", () => JSON.parse(open("./submissions.json")).submissionIds)

// A representative (synthetic) whiteboard PNG payload (~6KB). The mock ignores
// the bytes, but the pipeline still carries them, so DB writes/serialisation are
// exercised at a realistic payload size.
const IMAGE_BASE64 = "iVBORw0KGgo" + "A".repeat(8000)

const submitLatency = new Trend("submit_latency", true)
const timeToGrade = new Trend("time_to_grade", true)
const gradedRate = new Rate("graded_rate")

export const options = {
  scenarios: {
    testing_day: {
      executor: "ramping-arrival-rate",
      startRate: Number(__ENV.START_RATE || 5),
      timeUnit: "1s",
      preAllocatedVUs: Number(__ENV.PRE_VUS || 60),
      maxVUs: Number(__ENV.MAX_VUS || 400),
      stages: [
        { target: Number(__ENV.PEAK_RATE || 50), duration: __ENV.RAMP || "5s" }, // burst up
        { target: Number(__ENV.PEAK_RATE || 50), duration: __ENV.HOLD || "20s" }, // sustained
        { target: 5, duration: "5s" } // taper
      ]
    }
  },
  thresholds: {
    submit_latency: ["p(95)<500"], // accept latency must stay low under spike
    time_to_grade: ["p(95)<30000"], // end-to-end grade within 30s at p95
    graded_rate: ["rate>0.95"], // ≥95% of followed submissions reach graded
    "http_req_failed{name:submit}": ["rate<0.01"]
  }
}

export default function () {
  const index = exec.scenario.iterationInTest
  if (index >= data.length) return // ran past the seeded submissions; nothing to do
  const id = data[index]

  const res = http.post(`${BASE}/api/submissions/${id}`, JSON.stringify({ imageBase64: IMAGE_BASE64 }), {
    headers: { "Content-Type": "application/json" },
    tags: { name: "submit" }
  })
  submitLatency.add(res.timings.duration)
  // 202 = accepted; 409 = already submitted (e.g. a re-run) — both let us poll.
  check(res, { "submit accepted": (r) => r.status === 202 || r.status === 409 })

  const start = Date.now()
  let graded = false
  for (let i = 0; i < 60; i++) {
    const poll = http.get(`${BASE}/api/submissions/${id}`, { tags: { name: "poll" } })
    const status = poll.status === 200 ? poll.json("status") : null
    if (status === "graded" || status === "failed") {
      graded = status === "graded"
      break
    }
    sleep(1)
  }
  timeToGrade.add(Date.now() - start)
  gradedRate.add(graded)
}
