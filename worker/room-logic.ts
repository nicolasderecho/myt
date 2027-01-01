import { addMessage, isTooFast, MESSAGES_PER_FLOOD_SERVER, type ChatMessage } from '../src/shared/chat'
import { applyAction, type Action, type ActionResult, type GameState, type PlayerId } from '../src/shared/game'
import { logged } from '../src/shared/log'
import { parseClientMessage } from '../src/shared/protocol'
import type { Rng } from '../src/shared/rng'

/** What changed: the game or the chat, never both. */
type Result = (ActionResult & { ack?: number }) | { ok: true; chat: ChatMessage[] }

/** applyAction(), and its entry in the log. */
export function applyAndLog(state: GameState, actor: PlayerId, action: Action, rng: Rng, now: number): ActionResult {
  const result = applyAction(state, actor, action, rng)
  return result.ok ? { ok: true, state: logged(state, result.state, actor, action, now) } : result
}

/** Raw WebSocket text in → validated, applied message out. Pure, so it is unit-tested. */
export function handleClientMessage(
  state: GameState,
  chat: readonly ChatMessage[],
  playerId: PlayerId,
  raw: string,
  rng: Rng,
  now: number,
): Result {
  const parsed = parseClientMessage(raw)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  const { message } = parsed
  if (message.type === 'action') return { ...applyAndLog(state, playerId, message.action, rng, now), ack: message.seq }

  const author = state.players.find((p) => p.id === playerId)
  if (!author) return { ok: false, error: 'You are not in this room' }
  const times = chat.filter((m) => m.player === playerId).map((m) => m.at)
  if (isTooFast(times, now, MESSAGES_PER_FLOOD_SERVER)) return { ok: false, error: 'Too many messages' }
  return { ok: true, chat: addMessage(chat, { ...author, seat: author.seat ?? 0 }, message.text, now) }
}
