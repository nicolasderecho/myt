import type { RoomSummary } from '../shared/lobby'
import type { Outage } from '../shared/outage'
import type { NewRoom } from '../shared/protocol'

/**
 * The lobby's HTTP API behind an interface, so components receive it as a
 * dependency (and tests can pass a fake instead of mocking `fetch`).
 */
export interface LobbyApi {
  listRooms(): Promise<RoomSummary[]>
  createRoom(room: NewRoom): Promise<string>
}

/** The server answered that it can't work. Without any answer it isn't this: it may be my connection. */
export class ServerProblem extends Error {
  readonly outage: Outage
  readonly at = new Date()

  constructor(outage: Outage) {
    super(outage)
    this.outage = outage
  }
}

function check(res: Response) {
  // Cloudflare also answers 429, without running our Worker, when its requests run out.
  if (res.status === 429) throw new ServerProblem('dailyLimit')
  if (res.status >= 500) throw new ServerProblem('unavailable')
  if (!res.ok) throw new Error(`${res.url} failed: ${res.status}`)
}

/** For a room that can't be reached, since a WebSocket doesn't say why. null: no answer, it may be my connection. */
export async function findOutage(): Promise<Outage | null> {
  try {
    const res = await fetch('/api/rooms')
    return res.status === 429 ? 'dailyLimit' : 'unavailable'
  } catch {
    return null
  }
}

export const httpLobbyApi: LobbyApi = {
  async listRooms() {
    const res = await fetch('/api/rooms')
    check(res)
    return res.json()
  },
  async createRoom(room) {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(room),
    })
    check(res)
    const { id } = (await res.json()) as { id: string }
    return id
  },
}
