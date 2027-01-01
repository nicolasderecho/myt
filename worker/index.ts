/**
 * Worker entry point: a tiny HTTP router for /api/*.
 * (Everything else is the React SPA, served as static assets — see cloudflare.config.ts.)
 *
 *   GET  /api/rooms            -> list open rooms (lobby)
 *   POST /api/rooms            -> create a room { hostName, roomName?, game?, isPrivate? } -> { id }
 *   GET  /api/rooms/:id/ws     -> WebSocket upgrade, forwarded to that room's Durable Object
 */
import { exports } from 'cloudflare:workers'
import { defaultRoomName } from '../src/shared/lobby'
import { outageOf } from '../src/shared/outage'
import { DAILY_LIMIT_CODE, newRoomSchema } from '../src/shared/protocol'
import { LOBBY_NAME } from './lobby'
import { refuse } from './refuse'

// Durable Object classes must be exported from the main module. They are then
// reachable (typed) via `exports.<ClassName>` — see cloudflare.config.ts.
export { GameRoom } from './game-room'
export { Lobby } from './lobby'

const ROOM_WS = /^\/api\/rooms\/([a-z0-9-]{1,36})\/ws$/

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const lobby = exports.Lobby.getByName(LOBBY_NAME)

  if (url.pathname === '/api/rooms' && request.method === 'GET') {
    return Response.json(await lobby.list())
  }

  if (url.pathname === '/api/rooms' && request.method === 'POST') {
    const body = newRoomSchema.safeParse(await request.json().catch(() => null))
    if (!body.success) return new Response('Invalid room', { status: 400 })
    const { hostName, roomName = defaultRoomName(hostName), game, isPrivate } = body.data
    // The list doesn't show private rooms. Their id is all that keeps strangers out, so it's too
    // long to guess.
    const id = isPrivate ? crypto.randomUUID() : crypto.randomUUID().slice(0, 8)
    // The lobby first: a room that it doesn't know would never be deleted.
    await lobby.create({ id, name: roomName, players: 0, createdAt: Date.now(), game, isPrivate })
    // Before answering: nobody can enter a room that isn't set up.
    await exports.GameRoom.getByName(id).setUp(id, game)
    return Response.json({ id }, { status: 201 })
  }

  const match = url.pathname.match(ROOM_WS)
  if (match) {
    // Validate before touching the Durable Object (each DO request is billed).
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 })
    }
    return exports.GameRoom.getByName(match[1]).fetch(request)
  }

  return new Response('Not found', { status: 404 })
}

export default {
  async fetch(request): Promise<Response> {
    try {
      return await route(request)
    } catch (error) {
      console.error('Request failed', error)
      const limit = outageOf(error) === 'dailyLimit'
      // A browser can't read the status of a refused WebSocket, only a close code.
      if (limit && request.headers.get('Upgrade') === 'websocket') return refuse(DAILY_LIMIT_CODE, 'Daily limit')
      return limit ? new Response('Daily limit', { status: 429 }) : new Response('Unavailable', { status: 503 })
    }
  },

  /** Every hour: the cron in cloudflare.config.ts. */
  async scheduled() {
    await exports.Lobby.getByName(LOBBY_NAME).deleteEmptyRooms()
  },
} satisfies ExportedHandler<Env>
