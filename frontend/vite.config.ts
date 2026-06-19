import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Dev server on 5173; API base is configured via VITE_API_BASE (see .env.example).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 }
})
