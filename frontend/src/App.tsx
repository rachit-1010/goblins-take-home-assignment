import { Route, Routes } from "react-router-dom"
import { LandingPage } from "./pages/LandingPage"
import { AssignmentEditor } from "./pages/teacher/AssignmentEditor"
import { TeacherDashboard } from "./pages/teacher/Dashboard"
import { Report } from "./pages/teacher/Report"
import { StudentDashboard } from "./pages/student/Dashboard"
import { JoinPage } from "./pages/student/JoinPage"
import { SolvePage } from "./pages/student/SolvePage"

/**
 * Route map. Identity (name) is handled per-page by NameGate, not by route
 * guards, so any page can be linked to directly (e.g. a shared /join link).
 */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/teacher" element={<TeacherDashboard />} />
      <Route path="/teacher/a/:assignmentId" element={<AssignmentEditor />} />
      <Route path="/teacher/a/:assignmentId/report" element={<Report />} />
      <Route path="/student" element={<StudentDashboard />} />
      <Route path="/join/:code" element={<JoinPage />} />
      <Route path="/student/a/:assignmentId" element={<SolvePage />} />
    </Routes>
  )
}
