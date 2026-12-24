import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `vite dev` runs the React app AND the Worker + Durable Objects locally
// (in workerd, Cloudflare's runtime) — no Cloudflare account needed.
export default defineConfig({
  plugins: [react(), cloudflare()],
})
