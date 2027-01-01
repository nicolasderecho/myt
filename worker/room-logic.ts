import { applyAction, type ActionResult, type GameState, type PlayerId } from '../src/shared/game'
import { parseClientMessage } from '../src/shared/protocol'
import type { Rng } from '../src/shared/rng'

/** Raw WebSocket text in → validated, applied action out. Pure, so it is unit-tested. */
export function handleClientMessage(
  state: GameState,
  playerId: PlayerId,
  raw: string,
  rng: Rng,
): ActionResult & { ack?: number } {
  const parsed = parseClientMessage(raw)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  const { action, seq } = parsed.message
  return { ...applyAction(state, playerId, action, rng), ack: seq }
}
