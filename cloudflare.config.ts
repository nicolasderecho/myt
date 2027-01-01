/**
 * Cloudflare Worker configuration (replaces wrangler.jsonc).
 *
 * - The Worker (worker/index.ts) handles /api/*; everything else is the Vite-built
 *   React SPA served as static assets.
 * - Two Durable Object classes, exported by the Worker itself. Code reaches them
 *   through `exports` from "cloudflare:workers" (typed, no env bindings needed).
 */
import { defineConfig, exports, triggers } from 'cf/config'
// Importing the Worker module (instead of a path string) lets the generated
// types know its exports, so `exports.GameRoom` etc. are fully typed.
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'myt',
    compatibilityDate: '2026-12-01',
    entrypoint,
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    // At minute 0 of every hour: delete the rooms that nobody uses. Calls scheduled() of the Worker.
    triggers: [triggers.scheduled({ schedule: '0 * * * *' })],
    exports: {
      // One instance per game room: authoritative game state + WebSockets.
      GameRoom: exports.durableObject({ storage: 'sqlite' }),
      // A single global instance that tracks open rooms for the lobby list.
      Lobby: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
