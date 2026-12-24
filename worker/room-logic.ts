import { applyAction, type ActionResult, type GameState, type PlayerId } from '../src/shared/game'
import { parseClientMessage } from '../src/shared/protocol'
import type { Rng } from '../src/shared/rng'

/** Raw WebSocket text in → validated, applied action out. Pure, so it is unit-tested. */
export function handleClientMessage(
  state: GameState,
  playerId: PlayerId,
  raw: string,
  rng: Rng,
): ActionResult {
  const parsed = parseClientMessage(raw)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  return applyAction(state, playerId, parsed.message.action, rng)
}
