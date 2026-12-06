import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Local development: the plan API (server/) runs on 8081. In the clusters, Traefik routes /api/ to it.
  server: { proxy: { '/api': 'http://localhost:8081' } },
})
