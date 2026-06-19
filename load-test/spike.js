import { check, sleep } from "k6"
import exec from "k6/execution"
import http from "k6/http"
import { Trend } from "k6/metrics"

// Goblins grading pipeline — testing-day spike test.
// A burst of students submit work; we follow each one until it's graded.
//
// Self-contained: it seeds its own synthetic data via the API and cleans up
// after. Synthetic submissions grade against the built-in mock, so this costs
// nothing and never touches real grading. No DB, no .env, no setup — just:
//
//   k6 run load-test/spike.js
//
// Point it elsewhere with:  k6 run -e API_BASE=http://localhost:3000 load-test/spike.js

const API = __ENV.API_BASE || "https://api.goblins.rachitshah.dev"
const STUDENTS = Number(__ENV.STUDENTS || 300)
const QUESTIONS = Number(__ENV.QUESTIONS || 3)

// A stand-in whiteboard PNG. The mock ignores the bytes, but the pipeline still
// carries them, so DB writes happen at a realistic payload size.
const IMAGE = "iVBORw0KGgo" + "A".repeat(8000)

// Time from submit to a graded result.
const timeToGrade = new Trend("time_to_grade", true)

// The spike: ramp to 50 submissions/sec, hold, then stop.
export const options = {
  scenarios: {
    spike: {
      executor: "ramping-arrival-rate",
      startRate: 5,
      timeUnit: "1s",
      preAllocatedVUs: 100,
      maxVUs: 400,
      stages: [
        { target: 50, duration: "10s" },
        { target: 50, duration: "20s" },
        { target: 0, duration: "5s" }
      ]
    }
  },
  thresholds: {
    "http_req_duration{step:submit}": ["p(95)<1000"], // accept stays fast under load
    http_req_failed: ["rate<0.01"] // under 1% errors
  }
}

// Create the synthetic submissions on the server; hand their ids to the VUs.
export function setup() {
  const res = http.post(`${API}/api/loadtest/seed`, JSON.stringify({ students: STUDENTS, questions: QUESTIONS }), {
    headers: { "Content-Type": "application/json" }
  })
  check(res, { seeded: (r) => r.status === 201 })
  return { ids: res.json("submissionIds") }
}

export default function (data) {
  const id = data.ids[exec.scenario.iterationInTest]
  if (!id) return // ran past the seeded submissions

  // Submit the work — returns immediately; grading happens in the background.
  const res = http.post(`${API}/api/submissions/${id}`, JSON.stringify({ imageBase64: IMAGE }), {
    headers: { "Content-Type": "application/json" },
    tags: { step: "submit" }
  })
  check(res, { submitted: (r) => r.status === 202 || r.status === 409 })

  // Poll until it's graded, and record how long that took.
  const start = Date.now()
  for (let i = 0; i < 60; i++) {
    const status = http.get(`${API}/api/submissions/${id}`, { tags: { step: "poll" } }).json("status")
    if (status === "graded" || status === "failed") break
    sleep(1)
  }
  timeToGrade.add(Date.now() - start)
}

// Remove the synthetic data we created.
export function teardown() {
  http.post(`${API}/api/loadtest/cleanup`)
}
