import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `vite dev` runs the React app AND the Worker + Durable Objects locally
// (in workerd, Cloudflare's runtime) — no Cloudflare account needed.
export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      // Normal dev keeps rooms on disk (.cloudflare/); E2E runs (E2E=1, set by
      // playwright.config.ts) start from a clean in-memory state every time.
      persistState: !process.env.E2E,
    }),
  ],
})
