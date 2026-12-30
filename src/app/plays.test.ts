import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from '../shared/game'
import { predict } from '../shared/predict'
import { createRng } from '../shared/rng'
import { viewFor } from '../shared/view'
import { cardsPutDown } from './plays'

const rng = createRng(4)
const at = { x: 0.3, y: 0.6 }

describe('cardsPutDown: which cards left a hand or the table, and where they went', () => {
  let s: GameState
  const act = (actor: string, action: Action) => {
    const r = applyAction(s, actor, action, rng)
    if (!r.ok) throw new Error(r.error)
    s = r.state
  }
  /** What `viewer` can tell from their view before and after an action. */
  const seenBy = (viewer: string, actor: string, action: Action) => {
    const before = viewFor(s, viewer)
    act(actor, action)
    return cardsPutDown(before, viewFor(s, viewer))
  }

  beforeEach(() => {
    s = createGame(rng)
    act('ana', { type: 'join', name: 'Ana' })
    act('bob', { type: 'join', name: 'Bob' })
    act('ana', { type: 'deal', count: 3 })
  })

  it.each([true, false])('a card played from a hand, as it lands (face up: %s)', (faceUp) => {
    const cardId = s.hands.ana[0]
    const kind = faceUp ? s.cards[cardId] : undefined // nobody is told what a face-down card is
    const play = { type: 'play', cardId, ...at, faceUp } as const
    expect(seenBy('bob', 'ana', play)).toEqual([{ cardId, kind, from: 'hand', by: 'ana', to: 'table' }])
  })

  it('a card discarded from a hand', () => {
    const cardId = s.hands.ana[0]
    const expected = [{ cardId, kind: s.cards[cardId], from: 'hand', by: 'ana', to: 'discard' }]
    const before = viewFor(s, 'ana')
    expect(seenBy('bob', 'ana', { type: 'discard', cardId })).toEqual(expected)
    expect(cardsPutDown(before, viewFor(s, 'ana'))).toEqual(expected)
  })

  it('a card discarded from the table, whoever does it', () => {
    const cardId = s.hands.ana[0]
    act('ana', { type: 'play', cardId, ...at, faceUp: false })
    const [card] = viewFor(s, 'ana').table
    expect(seenBy('ana', 'bob', { type: 'discard', cardId })).toEqual([
      { cardId, kind: s.cards[cardId], from: 'table', card, to: 'discard' },
    ])
  })

  it('my own card as soon as I play it, and not again when the server answers', () => {
    const cardId = s.hands.ana[0]
    const play = { type: 'play', cardId, ...at, faceUp: true } as const
    const before = viewFor(s, 'ana')
    const guess = predict(before, play)
    expect(cardsPutDown(before, guess)).toMatchObject([{ cardId, from: 'hand', by: 'ana', to: 'table' }])
    act('ana', play)
    expect(cardsPutDown(guess, viewFor(s, 'ana'))).toEqual([])
  })

  it.each<[string, () => Action]>([
    ['from the deck to the table', () => ({ type: 'playFromDeck', ...at })],
    ['drawing', () => ({ type: 'draw', count: 2 })],
    ['a hand returned to the deck', () => ({ type: 'returnToDeck', cardId: s.hands.ana[0], position: 'top' })],
    ['leaving for good', () => ({ type: 'giveUpSeat' })],
    ['a reset', () => ({ type: 'reset' })],
  ])('nothing for other moves: %s', (_, makeAction) => {
    expect(seenBy('bob', 'ana', makeAction())).toEqual([])
  })

  it('nothing for a card played from the discard pile', () => {
    const cardId = s.hands.ana[0]
    act('ana', { type: 'discard', cardId })
    expect(seenBy('bob', 'ana', { type: 'play', cardId, ...at, faceUp: true })).toEqual([])
  })

  it('nothing when several actions were missed', () => {
    const before = viewFor(s, 'bob')
    act('ana', { type: 'play', cardId: s.hands.ana[0], ...at, faceUp: true })
    act('ana', { type: 'shuffle' })
    expect(cardsPutDown(before, viewFor(s, 'bob'))).toEqual([])
  })
})
