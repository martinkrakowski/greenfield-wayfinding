import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Local development: the plan API (server/) runs on 8081. In the clusters, Traefik routes /api/ to it.
  // Client unit tests only; server/ has its own node:test suite.
  test: { include: ['src/**/*.test.ts'], setupFiles: ['src/test/setup.ts'] },
  server: { proxy: { '/api': 'http://localhost:8081' } },
})
