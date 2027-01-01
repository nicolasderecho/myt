import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from './game'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(3)
let s: GameState
const act = (actor: string, action: Action) => {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}

beforeEach(() => {
  s = createGame(rng)
  for (const id of ['ana', 'bob']) act(id, { type: 'join', name: id })
  act('ana', { type: 'draw', count: 1 })
  act('ana', { type: 'discard', cardId: s.hands.ana[0] })
})

describe('the count of shuffles, for everybody to see that it happened', () => {
  it.each<Action>([{ type: 'shuffle' }, { type: 'recycleDiscard' }, { type: 'start' }, { type: 'reset' }])(
    '$type is one more',
    (action) => {
      expect(viewFor(s, 'bob').shuffles).toBeUndefined()
      act('ana', action)
      expect(viewFor(s, 'bob').shuffles).toBe(1)
      act('bob', { type: 'shuffle' })
      expect(viewFor(s, 'ana').shuffles).toBe(2)
    },
  )

  it('stays the same after anything else, also undoing it', () => {
    act('ana', { type: 'shuffle' })
    act('ana', { type: 'undo' })
    act('bob', { type: 'draw', count: 1 })
    expect(viewFor(s, 'bob').shuffles).toBe(1)
  })
})
