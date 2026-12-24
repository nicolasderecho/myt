import { describe, expect, it } from 'vitest'
import { EMPTY_ROOM_GRACE_MS, upsertRoom, visibleRooms, type RoomSummary } from './lobby'

const room = (over: Partial<RoomSummary> = {}): RoomSummary => ({
  id: 'r1',
  name: "Ana's game",
  players: 1,
  createdAt: 1_000,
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
})

describe('upsertRoom', () => {
  it('adds a new room or updates an existing one, keeping createdAt', () => {
    let rooms = upsertRoom([], room())
    rooms = upsertRoom(rooms, room({ players: 3, createdAt: 9_999 }))
    expect(rooms).toEqual([room({ players: 3 })])
  })
})
