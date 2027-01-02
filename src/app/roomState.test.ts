import { describe, expect, it } from 'vitest'
import type { ClientAction } from '../shared/protocol'
import type { PlayerView } from '../shared/view'
import { currentView, initialRoomState, roomReducer, type RoomEvent } from './roomState'

const serverView = (x: number, version = 1): PlayerView => ({
  me: 'ana',
  version,
  players: [],
  hand: [],
  deckCount: 0,
  discard: [],
  table: [{ id: 'c1', x, y: 0, faceUp: false, rotation: 0 }],
})
const move = (x: number): ClientAction => ({ type: 'move', cardId: 'c1', x, y: 0 })

const run = (...events: RoomEvent[]) => events.reduce(roomReducer, initialRoomState)
const cardX = (...events: RoomEvent[]) => currentView(run(...events))?.table[0].x

describe('optimistic updates', () => {
  const start: RoomEvent = { type: 'state', view: serverView(0) }
  const sent1: RoomEvent = { type: 'sent', seq: 1, action: move(0.1) }
  const sent2: RoomEvent = { type: 'sent', seq: 2, action: move(0.2) }

  it('shows my action before the server answers', () => {
    expect(cardX(start, sent1)).toBe(0.1)
  })

  it("keeps showing it when someone else's update arrives first", () => {
    expect(cardX(start, sent1, { type: 'state', view: serverView(0, 2) })).toBe(0.1)
  })

  it('switches to the truth once the server has processed it', () => {
    expect(cardX(start, sent1, { type: 'state', view: serverView(0.15, 2), ack: 1 })).toBe(0.15)
  })

  it('keeps later actions on top while only the first is confirmed', () => {
    expect(cardX(start, sent1, sent2, { type: 'state', view: serverView(0.1, 2), ack: 1 })).toBe(0.2)
  })

  it('rolls back a rejected action, keeping the others', () => {
    const rejected: RoomEvent = { type: 'error', message: 'no', ack: 1 }
    expect(cardX(start, sent1, rejected)).toBe(0)
    expect(run(start, sent1, rejected).error).toBe('no')
    expect(cardX(start, sent1, sent2, rejected)).toBe(0.2)
  })

  it('forgets unanswered actions on reconnect (they may have been lost)', () => {
    expect(cardX(start, sent1, { type: 'connected' })).toBe(0)
  })

  it('forgets the error when its notice is closed, and nothing else', () => {
    const closed = run(start, sent1, sent2, { type: 'error', message: 'no', ack: 1 }, { type: 'errorClosed' })
    expect(closed.error).toBeNull()
    expect(currentView(closed)?.table[0].x).toBe(0.2)
  })

  it('clears the last error when I do something else', () => {
    expect(run(start, sent1, { type: 'error', message: 'no', ack: 1 }, sent2).error).toBeNull()
  })
})
