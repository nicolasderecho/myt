import { describe, expect, it } from 'vitest'
import { applyAction, createGame } from '../src/shared/game'
import { createRng } from '../src/shared/rng'
import { handleClientMessage } from './room-logic'

const rng = createRng(5)
const seated = () => {
  const r = applyAction(createGame(rng), 'ana', { type: 'join', name: 'Ana' }, rng)
  if (!r.ok) throw new Error(r.error)
  return r.state
}

describe('handleClientMessage', () => {
  it('applies a valid action and returns the new state', () => {
    const msg = JSON.stringify({ type: 'action', action: { type: 'draw', count: 1 } })
    const r = handleClientMessage(seated(), 'ana', msg, rng)
    expect(r.ok && r.state.hands.ana).toHaveLength(1)
  })

  it('returns an error for invalid messages without touching state', () => {
    expect(handleClientMessage(seated(), 'ana', 'garbage', rng)).toMatchObject({ ok: false })
  })

  it('returns an error when the action is not allowed', () => {
    const msg = JSON.stringify({ type: 'action', action: { type: 'flip', cardId: 'c1' } })
    expect(handleClientMessage(seated(), 'ana', msg, rng)).toEqual({
      ok: false,
      error: 'That card is not on the table',
    })
  })

  it('returns the sequence number to acknowledge, for accepted and rejected actions', () => {
    const msg = (action: object) => JSON.stringify({ type: 'action', seq: 7, action })
    expect(handleClientMessage(seated(), 'ana', msg({ type: 'draw', count: 1 }), rng)).toMatchObject({ ok: true, ack: 7 })
    expect(handleClientMessage(seated(), 'ana', msg({ type: 'flip', cardId: 'c1' }), rng)).toMatchObject({ ok: false, ack: 7 })
  })
})
