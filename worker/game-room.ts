/**
 * GameRoom Durable Object — one instance per room.
 *
 * A Durable Object is a single-threaded, stateful server instance addressed by
 * name. All players of a room connect to the SAME instance, so it is the
 * natural "authoritative server": it owns the GameState, applies actions in
 * order, and sends each socket its own filtered view.
 *
 * This file is the "imperative shell": sockets, storage, lobby updates. The
 * actual rules live in src/shared (pure + unit-tested).
 *
 * Uses the WebSocket Hibernation API (ctx.acceptWebSocket): when the room is
 * idle, Cloudflare can evict the object from memory while keeping sockets
 * open. That is why state is persisted to storage and reloaded in the
 * constructor, and why per-socket data lives in "attachments".
 */
import { DurableObject, exports } from 'cloudflare:workers'
import type { ChatMessage } from '../src/shared/chat'
import type { GameId } from '../src/shared/cards'
import { applyAction, assignSeats, createGame, dropMissing, type Action, type GameState, type PlayerId } from '../src/shared/game'
import type { LogEntry } from '../src/shared/log'
import { outageOf } from '../src/shared/outage'
import { ROOM_FULL_CODE, ROOM_GONE_CODE, playerNameSchema, type ServerMessage } from '../src/shared/protocol'
import { randomRng } from '../src/shared/rng'
import { viewFor } from '../src/shared/view'
import { LOBBY_NAME } from './lobby'
import { refuse } from './refuse'
import { applyAndLog, handleClientMessage } from './room-logic'

interface Attachment {
  playerId: PlayerId
}

interface Answering {
  ws: WebSocket
  ack?: number
}

const STATE_KEY = 'state'
const ROOM_ID_KEY = 'roomId'
const CHAT_KEY = 'chat'
/** How often a room with players checks that they are still there. Each check is a billed request. */
const CHECK_PLAYERS_MS = 5 * 60_000

export class GameRoom extends DurableObject<Env> {
  private game: GameState | undefined
  private roomId: string | undefined
  private chat: ChatMessage[] = []
  private rng = randomRng()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Runs again after every hibernation wake-up: restore persisted state
    // before any message is processed.
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<GameState>(STATE_KEY)
      this.game = saved && assignSeats(saved)
      this.roomId = await ctx.storage.get<string>(ROOM_ID_KEY)
      this.chat = (await ctx.storage.get<ChatMessage[]>(CHAT_KEY)) ?? []
      await this.dropMissingPlayers()
    })
  }

  /**
   * Runs every CHECK_PLAYERS_MS while there are players. Alarms are saved in storage, so
   * after a crash this also wakes up a room that nobody opens again.
   * The last one tells the lobby that nobody is here, in case it didn't get the news.
   */
  async alarm() {
    await this.dropMissingPlayers()
    if (this.sockets().length > 0) return this.scheduleCheck()
    if (this.game) await this.reportToLobby(this.game)
  }

  /** Called by the Worker when the room is created, which is the only way to have one. */
  async setUp(roomId: string, game: GameId): Promise<void> {
    if (this.game) return
    this.roomId = roomId
    this.game = createGame(this.rng, game)
    await this.ctx.storage.put({ [ROOM_ID_KEY]: roomId, [STATE_KEY]: this.game })
  }

  /** How many players are here. For the lobby's cleanup. */
  async check() {
    return { deleted: false, players: new Set(this.sockets().map((ws) => attachment(ws).playerId)).size }
  }

  /** The lobby decides when, but the room has the last word: it knows if there is somebody. */
  async deleteIfEmpty() {
    if (this.sockets().length > 0) return this.check()
    // First in memory, so nobody can enter meanwhile.
    this.game = this.roomId = undefined
    this.chat = []
    await this.ctx.storage.deleteAll() // the alarm too. An object with nothing stored stops existing.
    return { deleted: true, players: 0 }
  }

  /** Called by the Worker with a WebSocket upgrade request. */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const playerId = url.searchParams.get('playerId') ?? ''
    const name = playerNameSchema.safeParse(url.searchParams.get('name') ?? '')
    if (!/^[\w-]{1,64}$/.test(playerId) || !name.success) {
      return new Response('Missing or invalid playerId/name', { status: 400 })
    }

    // Before writing anything, or asking for an old room would leave something stored again.
    if (!this.game) return refuse(ROOM_GONE_CODE, 'Room gone')

    const join = { type: 'join', name: name.data } as const
    if (!applyAction(this.game, playerId, join, this.rng).ok) return refuse(ROOM_FULL_CODE, 'Room full')
    // No `await` since the check, so nobody else can have taken the seat in between.
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ playerId } satisfies Attachment)
    // Before the game: the page appears with the first `state`, and what it already has is not news.
    send(server, { type: 'chatHistory', messages: this.chat, log: this.game.log ?? [] })
    await this.commit(playerId, join)
    if ((await this.ctx.storage.getAlarm()) === null) await this.scheduleCheck()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const { playerId } = ws.deserializeAttachment() as Attachment
    if (typeof message !== 'string' || !this.game) return
    const result = handleClientMessage(this.game, this.chat, playerId, message, this.rng, Date.now())
    if (!result.ok) {
      send(ws, { type: 'error', message: result.error, ack: 'ack' in result ? result.ack : undefined })
      return
    }
    try {
      if ('chat' in result) await this.saveChat(result.chat)
      else await this.accept(ws, playerId, result.state, result.ack)
    } catch (error) {
      // Nobody else could play either, so everybody is told. Their pages undo what wasn't saved.
      console.error('Could not save an action', error)
      for (const s of this.sockets()) send(s, { type: 'outage', outage: outageOf(error) })
    }
  }

  private async saveChat(chat: ChatMessage[]) {
    await this.ctx.storage.put(CHAT_KEY, chat)
    this.chat = chat
    for (const s of this.sockets()) send(s, { type: 'chatMessage', message: chat[chat.length - 1] })
  }

  private async accept(ws: WebSocket, playerId: PlayerId, state: GameState, ack?: number) {
    if (state.players.some((p) => p.id === playerId)) {
      await this.save(state, { ws, ack })
      return
    }
    // They gave up their seat. Tell all their tabs, or another one would reconnect and sit down again.
    // A message, not ws.close(): a tab that never sent anything doesn't notice that (see dev-notes).
    for (const s of this.sockets()) {
      if (attachment(s).playerId === playerId) send(s, { type: 'left' })
    }
    await this.save(state)
    await this.reportToLobby(state)
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    // Complete the closing handshake (reserved codes cannot be echoed back).
    const echoable = code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)
    try {
      if (echoable) ws.close(code, reason)
      else ws.close()
    } catch {
      // already closed
    }
    await this.disconnect(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.disconnect(ws)
  }

  /** A player is "gone" only when their LAST socket closes (they may have 2 tabs). */
  private async disconnect(ws: WebSocket) {
    const { playerId } = ws.deserializeAttachment() as Attachment
    const stillHere = this.sockets().some((s) => s !== ws && attachment(s).playerId === playerId)
    if (!stillHere) await this.commit(playerId, { type: 'leave' })
  }

  /**
   * `connected` is saved, and only `webSocketClose` turns it off. If the server stops
   * first, that never runs. The open sockets are the truth: they survive hibernation,
   * but not a restart.
   */
  private async dropMissingPlayers() {
    if (!this.game) return
    const present = new Set(this.sockets().map((ws) => attachment(ws).playerId))
    const game = dropMissing(this.game, present)
    if (game === this.game) return
    // The lobby first: if that fails nothing is saved, so the next check tries again.
    await this.reportToLobby(game)
    await this.save(game)
  }

  private scheduleCheck() {
    return this.ctx.storage.setAlarm(Date.now() + CHECK_PLAYERS_MS)
  }

  /** Apply a server-originated action (join/leave), then persist + broadcast. */
  private async commit(playerId: PlayerId, action: Action) {
    if (!this.game) return
    const result = applyAndLog(this.game, playerId, action, this.rng, Date.now())
    if (result.ok) await this.save(result.state)
    await this.reportToLobby(this.game)
  }

  /** `answering`: the socket whose action caused this, and its sequence number. */
  private async save(state: GameState, answering?: Answering) {
    // First saved: if it fails (the daily limit), the game in memory must stay as it was.
    await this.ctx.storage.put(STATE_KEY, state)
    const old = this.game?.log ?? []
    this.game = state
    this.broadcast(answering, state.log?.filter((entry) => !old.includes(entry)))
  }

  /** Every socket gets the view of ITS player — never the full state. */
  private broadcast(answering?: Answering, newLog: LogEntry[] = []) {
    if (!this.game) return
    for (const ws of this.sockets()) {
      const { playerId } = attachment(ws)
      if (!this.game.players.some((p) => p.id === playerId)) continue // just left, about to close
      const ack = ws === answering?.ws ? answering.ack : undefined
      send(ws, { type: 'state', view: viewFor(this.game, playerId), ack, ...(newLog.length > 0 && { log: newLog }) })
    }
  }

  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN)
  }

  private async reportToLobby(game: GameState) {
    if (!this.roomId) return
    const players = game.players.filter((p) => p.connected).length
    // RPC call to another Durable Object (typed via the Lobby class).
    await exports.Lobby.getByName(LOBBY_NAME).setPlayers(this.roomId, players)
  }
}

function attachment(ws: WebSocket): Attachment {
  return ws.deserializeAttachment() as Attachment
}

function send(ws: WebSocket, message: ServerMessage) {
  try {
    ws.send(JSON.stringify(message))
  } catch {
    // socket closed mid-send; it will be cleaned up by webSocketClose
  }
}
