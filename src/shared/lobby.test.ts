import { describe, expect, it } from 'vitest'
import {
  EMPTY_ROOM_GRACE_MS,
  EMPTY_ROOM_MS,
  MAX_ROOMS_PER_CLEANUP,
  reportPlayers,
  roomsToCheck,
  settleChecks,
  visibleRooms,
  type RoomRecord,
} from './lobby'

const room = (over: Partial<RoomRecord> = {}): RoomRecord => ({
  id: 'r1',
  name: "Ana's game",
  players: 1,
  createdAt: 1_000,
  changedAt: 1_000,
  ...over,
})

describe('visibleRooms', () => {
  it('lists rooms with players, newest first', () => {
    const rooms = [room({ id: 'old', createdAt: 1 }), room({ id: 'new', createdAt: 2 })]
    expect(visibleRooms(rooms, 10).map((r) => r.id)).toEqual(['new', 'old'])
  })

  it('keeps a just-created empty room (host is still connecting)', () => {
    const now = 5_000
    expect(visibleRooms([room({ players: 0, createdAt: now - 1 })], now)).toHaveLength(1)
  })

  it('hides empty rooms after the grace period', () => {
    const now = 1_000 + EMPTY_ROOM_GRACE_MS + 1
    expect(visibleRooms([room({ players: 0 })], now)).toEqual([])
  })

  it('never tells anybody about a private room, nor what is only for the cleanup', () => {
    const rooms = [room({ id: 'secret', isPrivate: true }), room({ id: 'open' })]
    expect(visibleRooms(rooms, 10)).toEqual([{ id: 'open', name: "Ana's game", players: 1, createdAt: 1_000 }])
  })
})

describe('reportPlayers', () => {
  it('notes the new count and when it changed', () => {
    expect(reportPlayers([room()], 'r1', 3, 9_000)).toEqual([room({ players: 3, changedAt: 9_000 })])
  })

  it('returns the same list when nothing changed, so it is not saved again', () => {
    const rooms = [room()]
    expect(reportPlayers(rooms, 'r1', 1, 9_000)).toBe(rooms)
  })

  it('starts to follow a room it did not know, without listing it', () => {
    const rooms = reportPlayers([], 'old', 2, 9_000)
    expect(rooms).toMatchObject([{ id: 'old', players: 2, changedAt: 9_000, isPrivate: true }])
    expect(visibleRooms(rooms, 9_000)).toEqual([])
  })
})

describe('cleanup of empty rooms', () => {
  const now = 1_000_000_000
  const old = now - EMPTY_ROOM_MS

  it('checks the rooms without changes for 6 hours, private ones too, oldest first', () => {
    expect(EMPTY_ROOM_MS).toBe(6 * 60 * 60 * 1000)
    const rooms = [
      room({ id: 'recent', players: 0, changedAt: old + 1 }),
      room({ id: 'empty', players: 0, changedAt: old }),
      room({ id: 'private', players: 0, changedAt: old - 1, isPrivate: true }),
    ]
    expect(roomsToCheck(rooms, now).map((r) => r.id)).toEqual(['private', 'empty'])
  })

  it('counts from the last change, not from the creation', () => {
    expect(roomsToCheck([room({ players: 0, createdAt: 0, changedAt: now - 1 })], now)).toEqual([])
  })

  it('also checks those that seem occupied: the news that they left may have been lost', () => {
    expect(roomsToCheck([room({ players: 2, changedAt: old })], now)).toHaveLength(1)
  })

  it('works with rooms saved before changes were noted', () => {
    expect(roomsToCheck([room({ createdAt: old, changedAt: undefined })], now)).toHaveLength(1)
  })

  it('leaves the rest for the next time when there are many', () => {
    const many = Array.from({ length: MAX_ROOMS_PER_CLEANUP + 5 }, (_, i) => room({ id: `r${i}`, changedAt: 0 }))
    expect(roomsToCheck(many, now)).toHaveLength(MAX_ROOMS_PER_CLEANUP)
  })

  it('forgets the deleted rooms, and counts again from now for the others', () => {
    const rooms = [room({ id: 'deleted' }), room({ id: 'in use', players: 0 }), room({ id: 'failed' })]
    const checks = [{ id: 'deleted', deleted: true, players: 0 }, { id: 'in use', deleted: false, players: 2 }]
    expect(settleChecks(rooms, checks, now)).toEqual([
      room({ id: 'in use', players: 2, changedAt: now }),
      room({ id: 'failed' }), // not answered: the next cleanup asks again
    ])
  })
})
