/**
 * The wire protocol between browser and server.
 *
 * Zod schemas are the single source of truth: TypeScript types are *inferred*
 * from them, and the server uses them to validate every incoming message.
 * Never trust the client — anything arriving over the network is parsed here
 * before it can touch game state.
 */
import { z } from 'zod'
import { GAMES } from './cards'
import { MAX_CHAT_LENGTH, type ChatMessage } from './chat'
import type { LogEntry } from './log'
import type { Outage } from './outage'
import { ENERGY_CARDS, RING_KINDS } from './rings'
import { ROTATION_STEP } from './rotation'
import { TOKENS } from './tokens'
import type { PlayerView } from './view'

export const MAX_NAME_LENGTH = 24
export const MAX_ROOM_NAME_LENGTH = 40
/** The cards of the largest deck. */
export const MAX_COUNT = 50

export const playerNameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH)

/** Body of POST /api/rooms. */
export const newRoomSchema = z.object({
  hostName: playerNameSchema,
  /** Without it, the room is named after the host. */
  roomName: z.string().trim().min(1).max(MAX_ROOM_NAME_LENGTH).optional(),
  game: z.enum(GAMES).default('base'),
  /** Not in the lobby's list: only who has the link can enter. */
  isPrivate: z.boolean().default(false),
})
export type NewRoom = z.infer<typeof newRoomSchema>

const ring = z.enum(RING_KINDS)
const cardId = z.string().min(1).max(16)
const playerId = z.string().min(1).max(64)
/** Table positions are normalized (0..1) so every screen size agrees. */
const coord = z.number().min(0).max(1)
const count = z.number().int().min(1).max(MAX_COUNT)

export const clientActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rename'), name: playerNameSchema }),
  // Leaving for good. (Closing the connection is not: see `leave` in game.ts.)
  z.object({ type: z.literal('giveUpSeat') }),
  // The same, for someone who is absent. Refused if they are connected.
  z.object({ type: z.literal('removePlayer'), playerId }),
  z.object({ type: z.literal('shuffle') }),
  z.object({ type: z.literal('draw'), count }),
  z.object({ type: z.literal('deal'), count }),
  z.object({ type: z.literal('play'), cardId, x: coord, y: coord, faceUp: z.boolean() }),
  // No cardId: the client doesn't know (and must not learn) which card is on top.
  z.object({ type: z.literal('playFromDeck'), x: coord, y: coord }),
  z.object({ type: z.literal('moveInHand'), cardId, index: z.number().int().min(0).max(MAX_COUNT) }),
  z.object({ type: z.literal('move'), cardId, x: coord, y: coord }),
  z.object({ type: z.literal('flip'), cardId }),
  // Relative, so quick presses and two players turning the same card add up.
  z.object({
    type: z.literal('rotate'),
    cardId,
    by: z.number().multipleOf(ROTATION_STEP).min(-180).max(180),
  }),
  z.object({ type: z.literal('discard'), cardId }),
  // Applying its effect, which also discards it. The server works out if it was used or consumed.
  z.object({ type: z.literal('use'), cardId }),
  z.object({ type: z.literal('takeToHand'), cardId }),
  z.object({
    type: z.literal('returnToDeck'),
    cardId,
    position: z.enum(['top', 'bottom']),
  }),
  z.object({ type: z.literal('searchDeck'), open: z.boolean() }),
  z.object({ type: z.literal('peekDeck'), count }),
  // Both lists in draw order. The server checks that they are exactly the cards I hold up.
  z.object({
    type: z.literal('returnPeeked'),
    top: z.array(cardId).max(MAX_COUNT),
    bottom: z.array(cardId).max(MAX_COUNT),
  }),
  // To one player only. The cards stay in my hand.
  z.object({
    type: z.literal('showHand'),
    to: playerId,
    cardIds: z.array(cardId).min(1).max(MAX_COUNT),
  }),
  // Either of the two can end it.
  z.object({ type: z.literal('stopShowing'), owner: playerId }),
  // Keep one of the cards shown to me.
  z.object({ type: z.literal('takeShown'), cardId }),
  z.object({ type: z.literal('askToken'), token: z.enum(TOKENS) }),
  // Only mine, so no playerId.
  z.object({ type: z.literal('discardToken'), token: z.enum(TOKENS) }),
  z.object({ type: z.literal('formGem') }),
  // All of them, both ways: the Balanza of the expansion.
  z.object({ type: z.literal('swapTokens'), with: playerId }),
  // The top card of the deck, which nobody sees. To start a game by hand, or to undo a `breakBarrier`.
  z.object({ type: z.literal('addBarrier') }),
  // No cardId: nobody knows which cards they are, so there is nothing to choose.
  z.object({ type: z.literal('breakBarrier') }),
  // Wins the game.
  z.object({ type: z.literal('drinkBeer') }),
  // The red gems of an object. Relative, like `rotate`.
  z.object({ type: z.literal('changeLifeGems'), cardId, by: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({ type: z.literal('changeCounter'), cardId, by: z.union([z.literal(1), z.literal(-1)]) }),
  // The rings of the expansion. Only mine, so no playerId. With `used: false`, to correct a mistake.
  z.object({ type: z.literal('markRing'), ring, used: z.boolean() }),
  // The power of Energía, which needs to know the cards. It marks the ring too.
  z.object({ type: z.literal('useEnergy'), cardIds: z.array(cardId).min(1).max(ENERGY_CARDS) }),
  z.object({ type: z.literal('changeRingCounter'), ring, by: z.union([z.literal(1), z.literal(-1)]) }),
  // Null: none.
  z.object({ type: z.literal('copyRing'), ring: ring.nullable() }),
  z.object({ type: z.literal('swapRing'), ring }),
  z.object({ type: z.literal('discardRing'), ring }),
  // No kind: it is random, and the server chooses.
  z.object({ type: z.literal('takeRing') }),
  z.object({ type: z.literal('recycleDiscard') }),
  // My last action, if it is one of UNDOABLE and it is still possible: see undoOf().
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('reset') }),
  // Without `first`, somebody at random. The server chooses, so nobody can cheat.
  z.object({ type: z.literal('start'), first: playerId.optional(), clockwise: z.boolean().optional() }),
  // Only the turn, without touching the cards. Without `player`, somebody at random.
  z.object({ type: z.literal('setTurn'), player: playerId.optional(), clockwise: z.boolean() }),
  // Whose turn I end. If two players press it for an absent one, the second is refused.
  z.object({ type: z.literal('pass'), player: playerId }),
])

/** Actions a player may request. (join/leave are server-only; see game.ts.) */
export type ClientAction = z.infer<typeof clientActionSchema>

const actionMessageSchema = z.object({
  type: z.literal('action'),
  /** Numbers my actions, so the server can say which one it is answering. */
  seq: z.number().int().positive().optional(),
  action: clientActionSchema,
})

/** Not an action: it doesn't change the game. */
const chatMessageSchema = z.object({
  type: z.literal('chat'),
  text: z.string().trim().min(1).max(MAX_CHAT_LENGTH),
})

export const clientMessageSchema = z.discriminatedUnion('type', [actionMessageSchema, chatMessageSchema])
export type ClientMessage = z.infer<typeof clientMessageSchema>

/** WebSocket close code for "no seat for you". 4000-4999 are free for applications. */
export const ROOM_FULL_CODE = 4001
/** The same for "this room doesn't exist": it was deleted after being empty for hours, or it never did. */
export const ROOM_GONE_CODE = 4004
/** The server can't open the room until the daily limit starts again. */
export const DAILY_LIMIT_CODE = 4029

/** Server → client. The server only ever sends a player *their own* view. */
export type ServerMessage =
  /** `ack`: the `seq` this answers. Absent when caused by someone else. */
  /** `log`: only the entries that are new or changed. The same for everybody, so it isn't in the view. */
  | { type: 'state'; view: PlayerView; ack?: number; log?: LogEntry[] }
  | { type: 'error'; message: string; ack?: number }
  /** Confirms `giveUpSeat`, to all the tabs of that player. */
  | { type: 'left' }
  /** All the chat and the log, when I connect, before the first `state`. Then, each new message. */
  | { type: 'chatHistory'; messages: ChatMessage[]; log?: LogEntry[] }
  | { type: 'chatMessage'; message: ChatMessage }
  /** An action couldn't be saved, so nobody can go on playing. */
  | { type: 'outage'; outage: Outage }

export type ParseResult = { ok: true; message: ClientMessage } | { ok: false; error: string }

export function parseClientMessage(raw: string): ParseResult {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'Invalid JSON' }
  }
  const result = clientMessageSchema.safeParse(json)
  if (!result.success) return { ok: false, error: z.prettifyError(result.error) }
  return { ok: true, message: result.data }
}
