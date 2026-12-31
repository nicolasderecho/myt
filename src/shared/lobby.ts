/** Lobby data shared by the Lobby Durable Object and the landing page. */

import type { GameId } from './cards'

export interface RoomSummary {
  id: string
  name: string
  players: number
  createdAt: number
  /** Absent in rooms saved before there was a choice: the base game. */
  game?: GameId
}

export const defaultRoomName = (hostName: string) => `Mesa de ${hostName}`

/**
 * A room is created over HTTP *before* the host's WebSocket connects, so for a
 * short while it has 0 players. Keep it listed during this grace period;
 * after that an empty room is considered abandoned.
 */
export const EMPTY_ROOM_GRACE_MS = 60_000

export function visibleRooms(rooms: readonly RoomSummary[], now: number): RoomSummary[] {
  return rooms
    .filter((r) => r.players > 0 || now - r.createdAt < EMPTY_ROOM_GRACE_MS)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function upsertRoom(rooms: readonly RoomSummary[], room: RoomSummary): RoomSummary[] {
  const existing = rooms.find((r) => r.id === room.id)
  if (!existing) return [...rooms, room]
  return rooms.map((r) => (r.id === room.id ? { ...room, createdAt: r.createdAt } : r))
}
