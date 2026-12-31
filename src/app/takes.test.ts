import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from '../shared/game'
import { predict } from '../shared/predict'
import { createRng } from '../shared/rng'
import { viewFor } from '../shared/view'
import { cardsTaken } from './takes'

const rng = createRng(4)
const at = { x: 0.3, y: 0.6 }
let s: GameState

function act(actor: string, action: Action) {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}

/** What `viewer` sees being taken when `actor` does something. */
function takesSeenBy(viewer: string, actor: string, action: Action) {
  const before = viewFor(s, viewer)
  act(actor, action)
  return cardsTaken(before, viewFor(s, viewer))
}

describe('cardsTaken', () => {
  beforeEach(() => {
    s = createGame(rng)
    act('ana', { type: 'join', name: 'Ana' })
    act('bob', { type: 'join', name: 'Bob' })
  })

  it('tells me which cards I drew from the deck', () => {
    const takes = takesSeenBy('ana', 'ana', { type: 'draw', count: 2 })
    expect(takes).toEqual(s.hands.ana.map((cardId) => ({ by: 'ana', cardId, from: 'deck' })))
  })

  it('tells others that a card was drawn, but not which one', () => {
    expect(takesSeenBy('bob', 'ana', { type: 'draw', count: 1 })).toEqual([{ by: 'ana', from: 'deck' }])
  })

  it('deals one card to each player per round', () => {
    const takes = takesSeenBy('ana', 'ana', { type: 'deal', count: 2 })
    expect(takes.map((t) => t.by)).toEqual(['ana', 'bob', 'ana', 'bob'])
  })

  it('a new game deals from the deck, whatever was in the hands and on the table', () => {
    act('ana', { type: 'draw', count: 5 })
    act('ana', { type: 'play', cardId: s.hands.ana[0], ...at, faceUp: true })
    const takes = takesSeenBy('ana', 'bob', { type: 'start' })
    expect(takes.map((t) => t.by)).toEqual(['ana', 'bob', 'ana', 'bob', 'ana', 'bob'])
    expect(takes.every((t) => t.from === 'deck')).toBe(true)
    expect(takes.flatMap((t) => t.cardId ?? [])).toEqual(s.hands.ana)
  })

  it.each(['ana', 'bob'])('a broken barrier comes from the barriers of its owner (seen by %s)', (viewer) => {
    act('ana', { type: 'start' })
    for (let i = 0; i < 3; i++) act('ana', { type: 'askToken', token: 'gem' })
    const takes = takesSeenBy(viewer, 'ana', { type: 'breakBarrier' })
    const cardId = s.hands.ana.at(-1)
    expect(takes).toEqual([{ by: 'ana', from: 'barrier', ...(viewer === 'ana' && { cardId }) }])
  })

  it.each(['ana', 'bob'])('a new barrier goes from the deck to the barriers of its owner (seen by %s)', (viewer) => {
    const expected = [{ by: 'ana', from: 'deck', to: 'barrier' }]
    expect(takesSeenBy(viewer, 'ana', { type: 'addBarrier' })).toEqual(expected) // their first one
    expect(takesSeenBy(viewer, 'ana', { type: 'addBarrier' })).toEqual(expected)
  })

  it.each([
    ['who takes it', 'ana', true],
    ['the others', 'bob', false],
  ])('a card taken from the discard pile: what %s can see', (_, viewer, isMine) => {
    act('ana', { type: 'draw', count: 1 })
    const cardId = s.hands.ana[0]
    act('ana', { type: 'discard', cardId })
    expect(takesSeenBy(viewer, 'ana', { type: 'takeToHand', cardId })).toEqual([
      { by: 'ana', from: 'discard', ...(isMine && { cardId, kind: s.cards[cardId] }) },
    ])
  })

  it.each([true, false])('sees a card taken from the table, as it lay there (face up: %s)', (faceUp) => {
    act('ana', { type: 'draw', count: 1 })
    const cardId = s.hands.ana[0]
    act('ana', { type: 'play', cardId, ...at, faceUp })
    const card = viewFor(s, 'bob').table[0]
    expect(takesSeenBy('bob', 'ana', { type: 'takeToHand', cardId })).toEqual([
      { by: 'ana', from: 'table', card, kind: faceUp ? s.cards[cardId] : undefined },
    ])
  })

  it('sees a card picked while searching the deck as coming from the deck', () => {
    act('ana', { type: 'searchDeck', open: true })
    const cardId = s.deck[5]
    expect(takesSeenBy('bob', 'ana', { type: 'takeToHand', cardId })).toEqual([{ by: 'ana', from: 'deck' }])
  })

  it('ignores actions that put nothing in a hand', () => {
    act('ana', { type: 'draw', count: 2 })
    const [cardId] = s.hands.ana
    expect(takesSeenBy('bob', 'ana', { type: 'discard', cardId })).toEqual([])
    expect(takesSeenBy('bob', 'ana', { type: 'returnToDeck', cardId, position: 'top' })).toEqual([])
    expect(takesSeenBy('bob', 'ana', { type: 'playFromDeck', ...at })).toEqual([])
    expect(takesSeenBy('bob', 'ana', { type: 'reset' })).toEqual([])
  })

  it('sees a card go from one hand to another, and only those two know which', () => {
    act('eva', { type: 'join', name: 'Eva' })
    act('ana', { type: 'draw', count: 2 })
    const cardId = s.hands.ana[0]
    const kind = s.cards[cardId]
    for (const [viewer, expected] of [
      ['ana', { by: 'bob', from: 'hand', of: 'ana', kind }],
      ['bob', { by: 'bob', cardId, from: 'hand', of: 'ana', kind }],
      ['eva', { by: 'bob', from: 'hand', of: 'ana' }],
    ] as const) {
      const start = s
      act('ana', { type: 'showHand', to: 'bob', cardIds: [cardId] })
      expect(takesSeenBy(viewer, 'bob', { type: 'takeShown', cardId })).toEqual([expected])
      s = start
    }
  })

  it('stays quiet when updates were missed (reconnecting)', () => {
    const before = viewFor(s, 'bob')
    act('ana', { type: 'draw', count: 1 })
    act('ana', { type: 'draw', count: 1 })
    expect(cardsTaken(before, viewFor(s, 'bob'))).toEqual([])
  })

  it('stays quiet when a rejected drag puts the card back in my hand', () => {
    act('ana', { type: 'draw', count: 1 })
    const view = viewFor(s, 'ana')
    const guess = predict(view, { type: 'play', cardId: view.hand[0].id, ...at, faceUp: true })
    expect(cardsTaken(guess, view)).toEqual([])
  })

  it('is not confused by my own unanswered drag from the deck', () => {
    const drag = { type: 'playFromDeck', ...at } as const
    const before = predict(viewFor(s, 'ana'), drag)
    act('bob', { type: 'draw', count: 1 })
    expect(cardsTaken(before, predict(viewFor(s, 'ana'), drag))).toEqual([{ by: 'bob', from: 'deck' }])
  })
})
