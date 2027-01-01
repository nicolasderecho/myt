/**
 * Why the server can't work. Cloudflare's free plan has daily limits (requests, written rows…), and
 * once one is reached everything that needs it fails until the next day.
 */
export type Outage = 'dailyLimit' | 'unavailable'

/**
 * Cloudflare has no error code for this, only a text, and doesn't document it. If it isn't
 * recognized the players just get a less precise message, and the log has the real one.
 */
export function outageOf(error: unknown): Outage {
  const message = error instanceof Error ? error.message : ''
  return /exceeded.*free tier/i.test(message) ? 'dailyLimit' : 'unavailable'
}

/** The daily limits start again at midnight UTC. */
export function nextReset(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
}
