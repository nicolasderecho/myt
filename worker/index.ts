/**
 * Worker entry point: a tiny HTTP router for /api/*.
 * (Everything else is the React SPA, served as static assets — see cloudflare.config.ts.)
 *
 *   GET  /api/rooms            -> list open rooms (lobby)
 *   POST /api/rooms            -> create a room { hostName, roomName?, isPrivate? } -> { id }
 *   GET  /api/rooms/:id/ws     -> WebSocket upgrade, forwarded to that room's Durable Object
 */
import { exports } from 'cloudflare:workers'
import { defaultRoomName } from '../src/shared/lobby'
import { newRoomSchema } from '../src/shared/protocol'
import { LOBBY_NAME } from './lobby'

// Durable Object classes must be exported from the main module. They are then
// reachable (typed) via `exports.<ClassName>` — see cloudflare.config.ts.
export { GameRoom } from './game-room'
export { Lobby } from './lobby'

const ROOM_WS = /^\/api\/rooms\/([a-z0-9-]{1,36})\/ws$/

export default {
  async fetch(request): Promise<Response> {
    const url = new URL(request.url)
    const lobby = exports.Lobby.getByName(LOBBY_NAME)

    if (url.pathname === '/api/rooms' && request.method === 'GET') {
      return Response.json(await lobby.list())
    }

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const body = newRoomSchema.safeParse(await request.json().catch(() => null))
      if (!body.success) return new Response('Invalid room', { status: 400 })
      const { hostName, roomName = defaultRoomName(hostName), isPrivate } = body.data
      // A private room is just one that the lobby doesn't know about. Its id is all that keeps
      // strangers out, so it's too long to guess.
      if (isPrivate) return Response.json({ id: crypto.randomUUID() }, { status: 201 })
      const id = crypto.randomUUID().slice(0, 8)
      await lobby.create({ id, name: roomName, players: 0, createdAt: Date.now() })
      return Response.json({ id }, { status: 201 })
    }

    const match = url.pathname.match(ROOM_WS)
    if (match) {
      // Validate before touching the Durable Object (each DO request is billed).
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket', { status: 426 })
      }
      const roomId = match[1]
      const forwarded = new URL(request.url)
      forwarded.searchParams.set('roomId', roomId)
      return exports.GameRoom.getByName(roomId).fetch(new Request(forwarded, request))
    }

    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
