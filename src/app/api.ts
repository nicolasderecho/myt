import type { RoomSummary } from '../shared/lobby'
import type { NewRoom } from '../shared/protocol'

/**
 * The lobby's HTTP API behind an interface, so components receive it as a
 * dependency (and tests can pass a fake instead of mocking `fetch`).
 */
export interface LobbyApi {
  listRooms(): Promise<RoomSummary[]>
  createRoom(room: NewRoom): Promise<string>
}

export const httpLobbyApi: LobbyApi = {
  async listRooms() {
    const res = await fetch('/api/rooms')
    if (!res.ok) throw new Error(`listRooms failed: ${res.status}`)
    return res.json()
  },
  async createRoom(room) {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(room),
    })
    if (!res.ok) throw new Error(`createRoom failed: ${res.status}`)
    const { id } = (await res.json()) as { id: string }
    return id
  },
}
