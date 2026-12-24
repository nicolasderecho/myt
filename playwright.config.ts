import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests: real browsers against the real app (React + Worker +
 * Durable Objects running locally). See docs/testing.md.
 */
const PORT = 5174 // not 5173, so a running `npm run dev` doesn't clash

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // --bypass-lock: allow running next to your own `npm run dev`. Safe because
    // the E2E server keeps its state in memory (no shared files).
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    env: { E2E: '1' },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
