import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Static site. There is no server to proxy to — the whole product runs in the
// browser, which is what makes it free to host and instant to open.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { host: true, port: 5173 },
  preview: { host: true, port: 5173 },
  build: { outDir: 'dist', sourcemap: false },
})
