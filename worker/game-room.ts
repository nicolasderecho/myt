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
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src/shared/game'
import { playerNameSchema, type ServerMessage } from '../src/shared/protocol'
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

export class GameRoom extends DurableObject<Env> {
  private game: GameState | undefined
  private roomId: string | undefined
  private rng = randomRng()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Runs again after every hibernation wake-up: restore persisted state
    // before any message is processed.
    ctx.blockConcurrencyWhile(async () => {
      this.game = await ctx.storage.get<GameState>(STATE_KEY)
      this.roomId = await ctx.storage.get<string>(ROOM_ID_KEY)
    })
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
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ playerId } satisfies Attachment)

    await this.commit(playerId, { type: 'join', name: name.data })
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
    await this.save(result.state, { ws, ack: result.ack })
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

  /** Apply a server-originated action (join/leave), then persist + broadcast. */
  private async commit(playerId: PlayerId, action: Action) {
    this.game ??= createGame(this.rng)
    const result = applyAction(this.game, playerId, action, this.rng)
    if (result.ok) await this.save(result.state)
    await this.reportToLobby()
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
      const ack = ws === answering?.ws ? answering.ack : undefined
      send(ws, { type: 'state', view: viewFor(this.game, attachment(ws).playerId), ack })
    }
  }

  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN)
  }

  private async reportToLobby() {
    if (!this.roomId || !this.game) return
    const players = this.game.players.filter((p) => p.connected).length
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
