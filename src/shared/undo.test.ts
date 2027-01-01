import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, dropMissing, type Action, type GameState } from './game'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(5)
let s: GameState
const tryTo = (actor: string, action: Action) => applyAction(s, actor, action, rng)
const act = (actor: string, action: Action) => {
  const r = tryTo(actor, action)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
/** Where every card is, which is what an undo has to bring back. */
const cards = ({ deck, discard, hands, table, barriers }: GameState) => ({ deck, discard, hands, table, barriers })
const expectNoCardLost = () => {
  const peeked = Object.values(s.peeks ?? {})
  const all = [s.deck, s.discard, s.table.map((c) => c.id), ...Object.values(s.hands), ...Object.values(s.barriers ?? {}), ...peeked]
  expect(all.flat().toSorted()).toEqual(Object.keys(s.cards).toSorted())
}
const canUndo = (who: string) => viewFor(s, who).canUndo

const at = { x: 0.3, y: 0.6 }
const recycle = { type: 'recycleDiscard' } as const
const toBottom = (cardId: string) => ({ type: 'returnToDeck', cardId, position: 'bottom' }) as const

beforeEach(() => {
  s = createGame(rng)
  for (const id of ['ana', 'bob']) act(id, { type: 'join', name: id })
  act('ana', { type: 'start', first: 'ana' })
  for (const who of ['ana', 'bob', 'ana']) {
    act(who, { type: 'draw', count: 1 })
    act(who, { type: 'discard', cardId: s.hands[who][0] })
  }
  act('ana', { type: 'playFromDeck', ...at })
  act('ana', { type: 'playFromDeck', x: 0.7, y: 0.2 })
  act('ana', { type: 'rotate', cardId: s.table[0].id, by: 30 })
})

describe('undo', () => {
  it.each<[string, () => Action]>([
    ['recycleDiscard', () => recycle],
    ['shuffle', () => ({ type: 'shuffle' })],
    ['addBarrier', () => ({ type: 'addBarrier' })],
    ['a card of my hand to the bottom', () => toBottom(s.hands.ana[1])],
    ['a card of the table to the bottom', () => toBottom(s.table[0].id)],
    ['a card of the discard pile to the bottom', () => toBottom(s.discard[1])],
  ])('%s: every card goes back to where it was', (_, action) => {
    const before = cards(s)
    const done = action()
    act('ana', done)
    expect(cards(s)).not.toEqual(before)
    expect(canUndo('ana')).toBe(done.type)
    act('ana', { type: 'undo' })
    expect(cards(s)).toEqual(before)
    expect(canUndo('ana')).toBeUndefined() // only once
    expect(tryTo('ana', { type: 'undo' }).ok).toBe(false)
  })

  it('a card that I was looking at in the deck goes back to its place', () => {
    act('ana', { type: 'searchDeck', open: true })
    const before = cards(s)
    act('ana', toBottom(s.deck[7]))
    act('ana', { type: 'undo' })
    expect(cards(s)).toEqual(before)
  })

  it('a barrier added before any game leaves me without barriers, not with zero', () => {
    act('ana', { type: 'reset' })
    act('ana', { type: 'addBarrier' })
    act('ana', { type: 'undo' })
    expect(viewFor(s, 'ana').players[0]).not.toHaveProperty('barrierCount')
  })

  it('is not offered for what can be undone by hand', () => {
    act('ana', { type: 'returnToDeck', cardId: s.hands.ana[0], position: 'top' })
    expect(canUndo('ana')).toBeUndefined()
    act('ana', { type: 'draw', count: 1 })
    expect(canUndo('ana')).toBeUndefined()
  })

  it('only the last one', () => {
    act('ana', recycle)
    const before = cards(s)
    act('ana', { type: 'shuffle' })
    act('ana', { type: 'undo' })
    expect(cards(s)).toEqual(before)
    expect(canUndo('ana')).toBeUndefined()
  })
})

describe('who can undo', () => {
  it('only the player who did it', () => {
    act('ana', recycle)
    expect(canUndo('bob')).toBeUndefined()
    expect(tryTo('bob', { type: 'undo' }).ok).toBe(false)
    expect(canUndo('ana')).toBe('recycleDiscard')
  })

  it('everybody is told', () => {
    act('ana', recycle)
    act('ana', { type: 'undo' })
    expect(viewFor(s, 'bob').lastMove).toEqual({
      player: 'ana', name: 'ana', how: 'undone', action: 'recycleDiscard', version: s.version,
    })
  })

  it('nobody learns the order of the deck from it', () => {
    act('ana', recycle)
    for (const who of ['ana', 'bob']) {
      const view = viewFor(s, who)
      expect(view).not.toHaveProperty('undo')
      for (const id of s.deck) expect(JSON.stringify(view)).not.toContain(`"${id}"`)
    }
  })
})

describe('what happens in between', () => {
  it('is kept, if it has nothing to do with the deck', () => {
    const { discard, deck } = s
    act('ana', recycle)
    act('bob', { type: 'move', cardId: s.table[0].id, x: 0.9, y: 0.9 })
    const cardId = s.hands.bob[0]
    act('bob', { type: 'discard', cardId })
    act('ana', { type: 'undo' })
    expect(s.deck).toEqual(deck)
    expect(s.discard).toEqual([...discard, cardId])
    expect(s.table.at(-1)).toMatchObject({ x: 0.9, y: 0.9 })
    expectNoCardLost()
  })

  it.each<[string, Action]>([
    ['somebody draws', { type: 'draw', count: 1 }],
    ['somebody looks at the first cards', { type: 'peekDeck', count: 2 }],
    ['somebody shuffles', { type: 'shuffle' }],
    ['another game starts', { type: 'start' }],
    ['the game is reset', { type: 'reset' }],
  ])('it is too late if %s', (_, action) => {
    act('ana', recycle)
    act('bob', action)
    expect(canUndo('ana')).toBeUndefined()
    expect(tryTo('ana', { type: 'undo' })).toEqual({ ok: false, error: 'Ya no se puede deshacer' })
  })

  it('it is too late for a barrier that I have already broken', () => {
    act('ana', { type: 'addBarrier' })
    for (let i = 0; i < 3; i++) act('ana', { type: 'askToken', token: 'gem' })
    act('ana', { type: 'breakBarrier' })
    expect(canUndo('ana')).toBeUndefined()
    expect(tryTo('ana', { type: 'undo' }).ok).toBe(false)
  })

  it('no card is lost if somebody vanishes while looking at cards, which go back to the deck', () => {
    act('bob', { type: 'peekDeck', count: 2 })
    act('ana', { type: 'shuffle' })
    s = dropMissing(s, new Set(['ana']))
    expect(canUndo('ana')).toBeUndefined()
    expect(tryTo('ana', { type: 'undo' }).ok).toBe(false)
    expectNoCardLost()
  })

  it('a reload changes nothing', () => {
    act('ana', recycle)
    act('ana', { type: 'leave' })
    act('ana', { type: 'join', name: 'ana' })
    expect(canUndo('ana')).toBe('recycleDiscard')
  })
})
