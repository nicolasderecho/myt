import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from '../shared/game'
import { createRng } from '../shared/rng'
import { viewFor } from '../shared/view'
import { tokensMoved } from './tokenMoves'

const rng = createRng(4)
let s: GameState

function act(actor: string, action: Action) {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}

/** What Bob sees moving when `actor` does something. */
function movesSeen(actor: string, action: Action) {
  const before = viewFor(s, 'bob')
  act(actor, action)
  return tokensMoved(before, viewFor(s, 'bob'))
}

describe('tokensMoved', () => {
  beforeEach(() => {
    s = createGame(rng)
    act('ana', { type: 'join', name: 'Ana' })
    act('bob', { type: 'join', name: 'Bob' })
  })

  it('sees who asked for one, and who discarded one', () => {
    expect(movesSeen('ana', { type: 'askToken', token: 'orb' })).toEqual([{ playerId: 'ana', token: 'orb', gained: true }])
    expect(movesSeen('ana', { type: 'discardToken', token: 'orb' })).toEqual([
      { playerId: 'ana', token: 'orb', gained: false },
    ])
  })

  it('sees 3 orbs go and a gem come', () => {
    for (let i = 0; i < 3; i++) act('ana', { type: 'askToken', token: 'orb' })
    const orb = { playerId: 'ana', token: 'orb', gained: false }
    expect(movesSeen('ana', { type: 'formGem' })).toEqual([orb, orb, orb, { playerId: 'ana', token: 'gem', gained: true }])
  })

  it('never sends a crowd, however many there were', () => {
    for (let i = 0; i < 9; i++) act('ana', { type: 'askToken', token: 'orb' })
    expect(movesSeen('bob', { type: 'reset' })).toHaveLength(3)
  })

  it('stays quiet about other actions, new players and missed updates', () => {
    expect(movesSeen('ana', { type: 'draw', count: 1 })).toEqual([])
    expect(movesSeen('eva', { type: 'join', name: 'Eva' })).toEqual([])
    const before = viewFor(s, 'bob')
    act('ana', { type: 'askToken', token: 'orb' })
    act('ana', { type: 'askToken', token: 'orb' })
    expect(tokensMoved(before, viewFor(s, 'bob'))).toEqual([])
  })
})
