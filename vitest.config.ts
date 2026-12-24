import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Kept separate from vite.config.ts so tests don't boot the Cloudflare runtime.
// Two projects: pure logic runs in plain Node (fast), UI runs in jsdom.
export default defineConfig({
  plugins: [react()],
  test: {
    coverage: {
      include: ['src/**', 'worker/**'],
      exclude: ['**/*.test.*', 'src/test/**', 'src/main.tsx'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          environment: 'node',
          include: ['src/shared/**/*.test.ts', 'worker/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['src/app/**/*.test.{ts,tsx}'],
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
})
