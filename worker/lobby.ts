/**
 * Lobby Durable Object — a single global instance that knows every room: it lists the open
 * ones, and deletes those that have been empty for hours.
 *
 * Other code talks to it through RPC (calling its public methods on a stub),
 * e.g. `exports.Lobby.getByName(LOBBY_NAME).list()`. Because a Durable Object
 * processes calls one at a time, there are no race conditions on `rooms`.
 */
import { DurableObject, exports } from 'cloudflare:workers'
import {
  reportPlayers,
  roomsToCheck,
  settleChecks,
  visibleRooms,
  type RoomCheck,
  type RoomRecord,
  type RoomSummary,
} from '../src/shared/lobby'

export const LOBBY_NAME = 'global'
const ROOMS_KEY = 'rooms'

export class Lobby extends DurableObject<Env> {
  async list(): Promise<RoomSummary[]> {
    return visibleRooms(await this.rooms(), Date.now())
  }

  async create(room: RoomRecord): Promise<void> {
    await this.ctx.storage.put(ROOMS_KEY, [...(await this.rooms()), { ...room, changedAt: Date.now() }])
  }

  /** Called by a GameRoom when its connected-player count may have changed. */
  async setPlayers(roomId: string, players: number): Promise<void> {
    const saved = await this.rooms()
    const rooms = reportPlayers(saved, roomId, players, Date.now())
    // Every write counts towards the daily limit.
    if (rooms !== saved) await this.ctx.storage.put(ROOMS_KEY, rooms)
  }

  /** Called every hour (see cloudflare.config.ts). What fails now is done by a later run. */
  async deleteEmptyRooms(): Promise<void> {
    const checks: RoomCheck[] = []
    for (const { id, players } of roomsToCheck(await this.rooms(), Date.now())) {
      const room = exports.GameRoom.getByName(id)
      try {
        // If we believed it occupied, its 6 hours start now even if it turns out to be empty.
        checks.push({ id, ...(players === 0 ? await room.deleteIfEmpty() : await room.check()) })
      } catch (error) {
        console.error('Could not check a room', error)
      }
    }
    if (checks.length === 0) return
    // Read again: rooms can have reported changes during the calls.
    await this.ctx.storage.put(ROOMS_KEY, settleChecks(await this.rooms(), checks, Date.now()))
  }

  private async rooms(): Promise<readonly RoomRecord[]> {
    return (await this.ctx.storage.get<RoomRecord[]>(ROOMS_KEY)) ?? []
  }
}
