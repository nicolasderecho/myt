/**
 * The chat of a room. Apart from GameState on purpose: undoing or restarting a game must not touch
 * it, and the game is sent whole after every move. See docs/architecture.md, §51.
 */
import type { PlayerId } from './game'

export const MAX_CHAT_LENGTH = 200
export const MAX_CHAT_MESSAGES = 50

export interface ChatMessage {
  /** They grow by one, so the client can tell what it has already read. */
  id: number
  player: PlayerId
  /** As they were when it was written: the player can change their name, or leave. */
  name: string
  seat: number
  text: string
  /** When the server got it. */
  at: number
}

export function addMessage(
  chat: readonly ChatMessage[],
  author: { id: PlayerId; name: string; seat: number },
  text: string,
  at: number,
): ChatMessage[] {
  const id = (chat.at(-1)?.id ?? 0) + 1
  return [...chat, { id, player: author.id, name: author.name, seat: author.seat, text, at }].slice(-MAX_CHAT_MESSAGES)
}

/** Every message is a written row, and there is a daily limit of them. */
const FLOOD_MS = 10_000
export const MESSAGES_PER_FLOOD = 5
/** The server allows more than the page, whose messages can arrive closer together than they were sent. */
export const MESSAGES_PER_FLOOD_SERVER = 2 * MESSAGES_PER_FLOOD

/** `times`: when this player sent their last messages. */
export const isTooFast = (times: readonly number[], now: number, max: number) =>
  times.filter((t) => now - t < FLOOD_MS).length >= max
