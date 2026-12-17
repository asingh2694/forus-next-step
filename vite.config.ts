import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import { liveApi } from "./server/live-api"

export default defineConfig({
  base: "./",
  plugins: [react(), liveApi()],
  server: { host: "0.0.0.0", port: 5173 },
  preview: { host: "0.0.0.0", port: 5173 },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
})
