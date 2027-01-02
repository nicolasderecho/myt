import { beforeEach, describe, expect, it } from 'vitest'
import { howToUse, type CardKind } from './cards'
import { applyAction, createGame, type Action, type GameState } from './game'
import { logged } from './log'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(41)
let s: GameState
const tryTo = (actor: string, action: Action) => applyAction(s, actor, action, rng)
const act = (actor: string, action: Action) => {
  const r = tryTo(actor, action)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
/** Puts a card of that kind in Ana's hand, or on the table. */
function give(kind: CardKind, zone: 'hand' | 'table', faceUp = true) {
  const id = s.deck.find((id) => s.cards[id] === kind)!
  s = { ...s, deck: s.deck.filter((c) => c !== id) }
  if (zone === 'hand') s = { ...s, hands: { ...s.hands, ana: [...s.hands.ana, id] } }
  else s = { ...s, table: [...s.table, { id, x: 0.5, y: 0.5, faceUp, rotation: 0 }] }
  return id
}

beforeEach(() => {
  s = createGame(rng, 'expansion')
  for (const id of ['ana', 'bob']) act(id, { type: 'join', name: id })
})

describe('howToUse', () => {
  it.each<[CardKind, 'hand' | 'table', ReturnType<typeof howToUse>]>([
    ['fuego', 'table', 'consumed'],
    ['fuego', 'hand', null], // an object has to be on the table first
    ['atacar', 'hand', 'used'],
    ['flash', 'hand', 'used'],
    ['flash', 'table', 'used'], // some play it there first, for everybody to read it
    ['bomba', 'table', 'exploded'], // it can't be consumed
    ['bomba', 'hand', null],
    ['piedra_torre', 'table', null],
  ])('%s, in the %s: %s', (kind, zone, how) => expect(howToUse(kind, zone)).toBe(how))
})

describe('use', () => {
  it('discards an object of the table, and says that it was consumed', () => {
    const cardId = give('anulador', 'table')
    act('bob', { type: 'use', cardId })
    expect(s.table).toEqual([])
    expect(s.discard).toEqual([cardId])
    expect(s.lastMove).toEqual({ player: 'bob', name: 'bob', kind: 'anulador', how: 'consumed', version: s.version })
  })

  it('discards a spell of my hand, and says that it was used', () => {
    const cardId = give('atacar', 'hand')
    act('ana', { type: 'use', cardId })
    expect(s.hands.ana).toEqual([])
    expect(s.discard).toEqual([cardId])
    expect(s.lastMove).toMatchObject({ player: 'ana', kind: 'atacar', how: 'used' })
  })

  it('discards a Bomba of the table, and says that it exploded', () => {
    const cardId = give('bomba', 'table')
    const before = s
    act('ana', { type: 'use', cardId })
    expect(s.discard).toEqual([cardId])
    expect(s.lastMove).toMatchObject({ player: 'ana', kind: 'bomba', how: 'exploded' })
    expect(logged(before, s, 'ana', { type: 'use', cardId }, 0).log?.at(-1)?.text).toBe('hizo explotar Bomba')
  })

  it.each<[string, () => string]>([
    ['an object of my hand', () => give('fuego', 'hand')],
    ['a face-down card', () => give('fuego', 'table', false)],
    ['a card that has nothing to consume', () => give('piedra_torre', 'table')],
    ['a Bomba of my hand', () => give('bomba', 'hand')],
    ['a card of the deck', () => s.deck[0]],
  ])('is refused for %s', (_, card) => {
    expect(tryTo('ana', { type: 'use', cardId: card() }).ok).toBe(false)
  })

  it("is refused for a card of somebody else's hand", () => {
    expect(tryTo('bob', { type: 'use', cardId: give('atacar', 'hand') }).ok).toBe(false)
  })
})

describe('the last move', () => {
  it('also tells what was discarded', () => {
    act('ana', { type: 'discard', cardId: give('atacar', 'hand') })
    expect(s.lastMove).toMatchObject({ player: 'ana', kind: 'atacar', how: 'discarded' })
  })

  it('stays the same after other actions, so nobody is told twice', () => {
    act('ana', { type: 'discard', cardId: give('atacar', 'hand') })
    const { lastMove } = s
    act('bob', { type: 'draw', count: 1 })
    expect(s.lastMove).toEqual(lastMove)
  })

  it('reaches everybody, and is forgotten in a new game', () => {
    act('ana', { type: 'discard', cardId: give('atacar', 'hand') })
    expect(viewFor(s, 'bob').lastMove).toEqual(s.lastMove)
    act('ana', { type: 'reset' })
    expect(viewFor(s, 'bob').lastMove).toBeUndefined()
  })
})
