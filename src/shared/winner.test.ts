import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from './game'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(12)
let s: GameState
const attempt = (actor: string, action: Action) => applyAction(s, actor, action, rng)
const act = (actor: string, action: Action) => {
  const r = attempt(actor, action)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
const gems = (actor: string, n: number) => {
  for (let i = 0; i < n; i++) act(actor, { type: 'askToken', token: 'gem' })
}
const breakBarriers = (actor: string) => {
  gems(actor, 6)
  for (let i = 0; i < 2; i++) act(actor, { type: 'breakBarrier' })
}

beforeEach(() => {
  s = createGame(rng)
  for (const id of ['ana', 'bob']) act(id, { type: 'join', name: id })
})

describe('drinking the beer', () => {
  it('without barriers and with 3 gems, wins the game, and everybody knows', () => {
    act('ana', { type: 'start' })
    breakBarriers('ana')
    gems('ana', 3)
    act('ana', { type: 'drinkBeer' })
    for (const viewer of ['ana', 'bob']) expect(viewFor(s, viewer).winner).toEqual({ id: 'ana', name: 'ana' })
  })

  it('is refused with a barrier left, with fewer gems, or before the game starts', () => {
    gems('ana', 3)
    expect(attempt('ana', { type: 'drinkBeer' }).ok).toBe(false)
    act('ana', { type: 'start' })
    gems('ana', 6)
    act('ana', { type: 'breakBarrier' })
    expect(attempt('ana', { type: 'drinkBeer' }).ok).toBe(false)
    act('ana', { type: 'breakBarrier' }) // the last 3 gems
    gems('ana', 2)
    expect(attempt('ana', { type: 'drinkBeer' }).ok).toBe(false)
    expect(viewFor(s, 'ana')).not.toHaveProperty('winner')
  })

  describe('once somebody won', () => {
    beforeEach(() => {
      act('ana', { type: 'start' })
      for (const id of ['ana', 'bob']) {
        breakBarriers(id)
        gems(id, 3)
      }
      act('ana', { type: 'drinkBeer' })
    })

    it('nobody else can: there is only one beer', () => {
      expect(attempt('bob', { type: 'drinkBeer' }).ok).toBe(false)
    })

    it('they are still the winner if they leave', () => {
      act('ana', { type: 'giveUpSeat' })
      expect(viewFor(s, 'bob').winner?.name).toBe('ana')
    })

    it.each(['start', 'reset'] as const)('a %s forgets it', (type) => {
      act('bob', { type })
      expect(viewFor(s, 'bob')).not.toHaveProperty('winner')
      expect(viewFor(s, 'ana').canUndo).toBeUndefined()
    })
  })

  describe('undoing it, because somebody answered to the last gem', () => {
    beforeEach(() => {
      act('ana', { type: 'start', first: 'bob', clockwise: false })
      breakBarriers('ana')
      gems('ana', 3)
      act('ana', { type: 'drinkBeer' })
    })

    it('the game goes on as it was: the same turn, and the gems were never spent', () => {
      const { deck, hands } = s
      act('ana', { type: 'undo' })
      expect(s).toMatchObject({ deck, hands, turn: { player: 'bob', clockwise: false } })
      const view = viewFor(s, 'bob')
      expect(view).not.toHaveProperty('winner')
      expect(view.players[0].tokens).toEqual({ orb: 0, gem: 3 })
      expect(view.lastMove).toMatchObject({ player: 'ana', how: 'undone', action: 'drinkBeer' })
      act('ana', { type: 'drinkBeer' }) // it can be won again
      expect(s.winner?.id).toBe('ana')
    })

    it('only the winner can', () => {
      expect(viewFor(s, 'bob').canUndo).toBeUndefined()
      expect(attempt('bob', { type: 'undo' }).ok).toBe(false)
    })

    it('also after the cards moved, unlike the others: the deck has nothing to do with it', () => {
      act('bob', { type: 'draw', count: 1 })
      expect(viewFor(s, 'ana').canUndo).toBe('drinkBeer')
      const { deck, hands } = s
      act('ana', { type: 'undo' })
      expect(s).toMatchObject({ deck, hands })
    })

    it('without a turn if whoever had it is not at the table any more', () => {
      act('bob', { type: 'giveUpSeat' })
      act('ana', { type: 'undo' })
      expect(s.turn).toBeUndefined()
      expect(attempt('ana', { type: 'setTurn', player: 'ana', clockwise: true }).ok).toBe(true)
    })
  })
})
