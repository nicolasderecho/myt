/**
 * Lobby Durable Object — a single global instance listing open rooms.
 *
 * Other code talks to it through RPC (calling its public methods on a stub),
 * e.g. `exports.Lobby.getByName(LOBBY_NAME).list()`. Because a Durable Object
 * processes calls one at a time, there are no race conditions on `rooms`.
 */
import { DurableObject } from 'cloudflare:workers'
import { upsertRoom, visibleRooms, type RoomSummary } from '../src/shared/lobby'

export const LOBBY_NAME = 'global'
const ROOMS_KEY = 'rooms'

export class Lobby extends DurableObject<Env> {
  async list(): Promise<RoomSummary[]> {
    const saved = await this.rooms()
    const rooms = visibleRooms(saved, Date.now())
    // Drop abandoned rooms. Only if there are any: every write counts towards the daily limit.
    if (rooms.length < saved.length) await this.ctx.storage.put(ROOMS_KEY, rooms)
    return rooms
  }

  async create(room: RoomSummary): Promise<void> {
    await this.ctx.storage.put(ROOMS_KEY, upsertRoom(await this.rooms(), room))
  }

  /** Called by a GameRoom whenever its connected-player count changes. */
  async setPlayers(roomId: string, players: number): Promise<void> {
    const rooms = await this.rooms()
    const room = rooms.find((r) => r.id === roomId)
    if (!room) return // private, or opened by typing any URL: not listed
    await this.ctx.storage.put(ROOMS_KEY, upsertRoom(rooms, { ...room, players }))
  }

  private async rooms(): Promise<RoomSummary[]> {
    return (await this.ctx.storage.get<RoomSummary[]>(ROOMS_KEY)) ?? []
  }
}
