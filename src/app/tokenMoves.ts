/** Like takes.ts, for orbs and gems: which ones were just asked for or discarded, and by whom. */
import type { PlayerId } from '../shared/game'
import { ORBS_PER_GEM, TOKENS, tokensOf, type Token } from '../shared/tokens'
import type { PlayerView } from '../shared/view'

export interface TokenMove {
  playerId: PlayerId
  token: Token
  /** From the supply to the player, or the other way. */
  gained: boolean
}

export function tokensMoved(before: PlayerView, after: PlayerView): TokenMove[] {
  // One action = one version, as in cardsTaken().
  if (after.version !== before.version + 1) return []

  return after.players.flatMap((p) => {
    const old = before.players.find((b) => b.id === p.id)
    if (!old) return []
    return TOKENS.flatMap((token) => {
      const change = tokensOf(p)[token] - tokensOf(old)[token]
      // Only a reset moves more than a gem costs. Enough to understand it.
      const count = Math.min(Math.abs(change), ORBS_PER_GEM)
      return Array.from({ length: count }, () => ({ playerId: p.id, token, gained: change > 0 }))
    })
  })
}
