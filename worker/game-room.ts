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
import type { GameId } from '../src/shared/cards'
import { applyAction, assignSeats, createGame, dropMissing, type Action, type GameState, type PlayerId } from '../src/shared/game'
import { ROOM_FULL_CODE, playerNameSchema, type ServerMessage } from '../src/shared/protocol'
import { randomRng } from '../src/shared/rng'
import { viewFor } from '../src/shared/view'
import { LOBBY_NAME } from './lobby'
import { handleClientMessage } from './room-logic'

interface Attachment {
  playerId: PlayerId
}

interface Answering {
  ws: WebSocket
  ack?: number
}

const STATE_KEY = 'state'
const ROOM_ID_KEY = 'roomId'
/** How often a room with players checks that they are still there. Each check is a billed request. */
const CHECK_PLAYERS_MS = 5 * 60_000

export class GameRoom extends DurableObject<Env> {
  private game: GameState | undefined
  private roomId: string | undefined
  private rng = randomRng()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Runs again after every hibernation wake-up: restore persisted state
    // before any message is processed.
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<GameState>(STATE_KEY)
      this.game = saved && assignSeats(saved)
      this.roomId = await ctx.storage.get<string>(ROOM_ID_KEY)
      await this.dropMissingPlayers()
    })
  }

  /**
   * Runs every CHECK_PLAYERS_MS while there are players. Alarms are saved in storage, so
   * after a crash this also wakes up a room that nobody opens again.
   */
  async alarm() {
    await this.dropMissingPlayers()
    if (this.sockets().length > 0) await this.scheduleCheck()
  }

  /** Called by the Worker when the room is created. A room opened by typing any URL skips this: it plays the base game. */
  async setUp(game: GameId): Promise<void> {
    if (this.game) return
    this.game = createGame(this.rng, game)
    await this.ctx.storage.put(STATE_KEY, this.game)
  }

  /** Called by the Worker with a WebSocket upgrade request. */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const playerId = url.searchParams.get('playerId') ?? ''
    const name = playerNameSchema.safeParse(url.searchParams.get('name') ?? '')
    if (!/^[\w-]{1,64}$/.test(playerId) || !name.success) {
      return new Response('Missing or invalid playerId/name', { status: 400 })
    }

    if (!this.roomId) {
      this.roomId = url.searchParams.get('roomId') ?? undefined
      await this.ctx.storage.put(ROOM_ID_KEY, this.roomId)
    }

    const [client, server] = Object.values(new WebSocketPair())
    const join = { type: 'join', name: name.data } as const
    this.game ??= createGame(this.rng)
    if (!applyAction(this.game, playerId, join, this.rng).ok) {
      // Accept, then close: a browser can read a close code, but not why a connection was refused.
      // Not ctx.acceptWebSocket, so it never counts as one of the room's sockets.
      server.accept()
      server.close(ROOM_FULL_CODE, 'Room full')
      return new Response(null, { status: 101, webSocket: client })
    }
    // No `await` since the check, so nobody else can have taken the seat in between.
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ playerId } satisfies Attachment)
    await this.commit(playerId, join)
    if ((await this.ctx.storage.getAlarm()) === null) await this.scheduleCheck()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const { playerId } = ws.deserializeAttachment() as Attachment
    if (typeof message !== 'string' || !this.game) return
    const result = handleClientMessage(this.game, playerId, message, this.rng)
    if (!result.ok) {
      send(ws, { type: 'error', message: result.error, ack: result.ack })
      return
    }
    if (result.state.players.some((p) => p.id === playerId)) {
      await this.save(result.state, { ws, ack: result.ack })
      return
    }
    // They gave up their seat. Tell all their tabs, or another one would reconnect and sit down again.
    // A message, not ws.close(): a tab that never sent anything doesn't notice that (see dev-notes).
    for (const s of this.sockets()) {
      if (attachment(s).playerId === playerId) send(s, { type: 'left' })
    }
    await this.save(result.state)
    await this.reportToLobby(result.state)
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
    this.game ??= createGame(this.rng)
    const result = applyAction(this.game, playerId, action, this.rng)
    if (result.ok) await this.save(result.state)
    await this.reportToLobby(this.game)
  }

  /** `answering`: the socket whose action caused this, and its sequence number. */
  private async save(state: GameState, answering?: Answering) {
    this.game = state
    await this.ctx.storage.put(STATE_KEY, state)
    this.broadcast(answering)
  }

  /** Every socket gets the view of ITS player — never the full state. */
  private broadcast(answering?: Answering) {
    if (!this.game) return
    for (const ws of this.sockets()) {
      const { playerId } = attachment(ws)
      if (!this.game.players.some((p) => p.id === playerId)) continue // just left, about to close
      const ack = ws === answering?.ws ? answering.ack : undefined
      send(ws, { type: 'state', view: viewFor(this.game, playerId), ack })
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
