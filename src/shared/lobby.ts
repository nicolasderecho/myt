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

/** What the lobby saves. It knows every room, also the private ones, to be able to delete them. */
export interface RoomRecord extends RoomSummary {
  isPrivate?: boolean
  /** When `players` changed. Absent in rooms saved before this existed. */
  changedAt?: number
}

export const defaultRoomName = (hostName: string) => `Mesa de ${hostName}`

/**
 * A room is created over HTTP *before* the host's WebSocket connects, so for a
 * short while it has 0 players. Keep it listed during this grace period;
 * after that an empty room is considered abandoned.
 */
export const EMPTY_ROOM_GRACE_MS = 60_000

/** What the players see: no private rooms, and only the fields of RoomSummary. */
export function visibleRooms(rooms: readonly RoomRecord[], now: number): RoomSummary[] {
  return rooms
    .filter((r) => !r.isPrivate && (r.players > 0 || now - r.createdAt < EMPTY_ROOM_GRACE_MS))
    .map(({ id, name, players, createdAt, game }) => ({ id, name, players, createdAt, game }))
    .sort((a, b) => b.createdAt - a.createdAt)
}

/** Returns the same list if nothing changed, so the caller can skip saving it. */
export function reportPlayers(
  rooms: readonly RoomRecord[],
  id: string,
  players: number,
  now: number,
): readonly RoomRecord[] {
  const room = rooms.find((r) => r.id === id)
  // From before the lobby followed every room. Private, in case it was.
  if (!room) return [...rooms, { id, name: '', players, createdAt: now, changedAt: now, isPrivate: true }]
  if (room.players === players) return rooms
  return rooms.map((r) => (r === room ? { ...r, players, changedAt: now } : r))
}

/** How long a room is kept with nobody in it, in case they come back. */
export const EMPTY_ROOM_MS = 6 * 60 * 60_000
/** Each one is a call to another Durable Object, and a run can only make so many. */
export const MAX_ROOMS_PER_CLEANUP = 40

/**
 * The rooms that may have to be deleted, oldest first. Also those that seem to have players: if
 * the news that they left was lost, nobody else would ever notice.
 */
export function roomsToCheck(rooms: readonly RoomRecord[], now: number): RoomRecord[] {
  const changedAt = (r: RoomRecord) => r.changedAt ?? r.createdAt
  return rooms
    .filter((r) => now - changedAt(r) >= EMPTY_ROOM_MS)
    .sort((a, b) => changedAt(a) - changedAt(b))
    .slice(0, MAX_ROOMS_PER_CLEANUP)
}

/** What a room answered. */
export interface RoomCheck {
  id: string
  deleted: boolean
  players: number
}

/** Rooms without an answer stay as they were, so the next cleanup asks them again. */
export function settleChecks(rooms: readonly RoomRecord[], checks: readonly RoomCheck[], now: number): RoomRecord[] {
  const byId = new Map(checks.map((c) => [c.id, c]))
  return rooms
    .filter((r) => !byId.get(r.id)?.deleted)
    .map((r) => {
      const check = byId.get(r.id)
      return check ? { ...r, players: check.players, changedAt: now } : r
    })
}
