import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from './game'
import { predict } from './predict'
import type { ClientAction } from './protocol'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(4)
const at = { x: 0.3, y: 0.6 }

describe('predict: what my view will look like once the server accepts my action', () => {
  let s: GameState
  const act = (actor: string, action: Action) => {
    const r = applyAction(s, actor, action, rng)
    if (!r.ok) throw new Error(r.error)
    s = r.state
  }

  beforeEach(() => {
    s = createGame(rng)
    act('ana', { type: 'join', name: 'Ana' })
    act('bob', { type: 'join', name: 'Bob' })
    act('ana', { type: 'draw', count: 5 })
    act('ana', { type: 'discard', cardId: s.hands.ana[0] })
    act('ana', { type: 'play', cardId: s.hands.ana[0], x: 0.1, y: 0.1, faceUp: false })
    act('ana', { type: 'play', cardId: s.hands.ana[0], x: 0.2, y: 0.1, faceUp: true })
  })

  // The guarantee that matters: the guess equals what the server then sends.
  it.each<[string, () => ClientAction]>([
    ['play from hand, face up', () => ({ type: 'play', cardId: s.hands.ana[0], ...at, faceUp: true })],
    ['play from hand, face down', () => ({ type: 'play', cardId: s.hands.ana[0], ...at, faceUp: false })],
    ['play from discard', () => ({ type: 'play', cardId: s.discard[0], ...at, faceUp: true })],
    ['move on the table', () => ({ type: 'move', cardId: s.table[0].id, ...at })],
    ['rotate on the table', () => ({ type: 'rotate', cardId: s.table[0].id, by: -15 })],
    ['reorder the hand', () => ({ type: 'moveInHand', cardId: s.hands.ana[0], index: 1 })],
  ])('matches the server: %s', (_, makeAction) => {
    const action = makeAction()
    const guess = predict(viewFor(s, 'ana'), action)
    act('ana', action)
    expect({ ...guess, version: s.version }).toEqual(viewFor(s, 'ana'))
  })

  it.each([
    ['red gems', 'changeLifeGems', 'escudo', [1, -1, -1]],
    ['the counter', 'changeCounter', 'bomba', [1, 1, -1, -1]],
  ] as const)('matches the server: change %s', (_, type, kind, changes) => {
    const cardId = Object.keys(s.cards).find((id) => s.cards[id] === kind)!
    // Wherever the shuffle left it.
    s = {
      ...s,
      deck: s.deck.filter((id) => id !== cardId),
      discard: s.discard.filter((id) => id !== cardId),
      hands: Object.fromEntries(Object.entries(s.hands).map(([p, ids]) => [p, ids.filter((id) => id !== cardId)])),
      table: [{ id: cardId, ...at, faceUp: true, rotation: 0 }],
    }
    for (const by of changes) {
      const action: ClientAction = { type, cardId, by }
      const guess = predict(viewFor(s, 'ana'), action)
      act('ana', action)
      expect({ ...guess, version: s.version }).toEqual(viewFor(s, 'ana'))
    }
    const none = viewFor(s, 'ana')
    expect(predict(none, { type, cardId, by: -1 })).toBe(none)
  })

  it('hides "Deshacer" at once, so a double click is not sent twice', () => {
    act('ana', { type: 'shuffle' })
    const view = viewFor(s, 'ana')
    expect(view.canUndo).toBe('shuffle')
    const { canUndo: _, ...rest } = view
    expect(predict(view, { type: 'undo' })).toEqual(rest)
  })

  it('matches the server: return the cards I was looking at', () => {
    act('ana', { type: 'peekDeck', count: 3 })
    const [a, b, c] = s.peeks!.ana
    const action: ClientAction = { type: 'returnPeeked', top: [c, b], bottom: [a] }
    const guess = predict(viewFor(s, 'ana'), action)
    act('ana', action)
    expect({ ...guess, version: s.version }).toEqual(viewFor(s, 'ana'))
  })

  it('matches the server: stop searching the deck', () => {
    act('ana', { type: 'searchDeck', open: true })
    const guess = predict(viewFor(s, 'ana'), { type: 'searchDeck', open: false })
    act('ana', { type: 'searchDeck', open: false })
    expect({ ...guess, version: s.version }).toEqual(viewFor(s, 'ana'))
  })

  it.each([
    ['ana', 'bob'], // the player who looks
    ['bob', 'ana'], // the owner
  ])('matches the server: %s stops the showing', (me, other) => {
    act('ana', { type: 'draw', count: 1 })
    act('bob', { type: 'draw', count: 1 })
    act('bob', { type: 'showHand', to: 'ana', cardIds: s.hands.bob })
    const action: ClientAction = { type: 'stopShowing', owner: 'bob' }
    expect(viewFor(s, me).players.some((p) => p.showing?.to === me || p.showing?.to === other)).toBe(true)
    const guess = predict(viewFor(s, me), action)
    act(me, action)
    expect({ ...guess, version: s.version }).toEqual(viewFor(s, me))
  })

  it('ends the showing at once when I keep a card, which arrives later', () => {
    act('bob', { type: 'draw', count: 2 })
    act('bob', { type: 'showHand', to: 'ana', cardIds: s.hands.bob })
    const before = viewFor(s, 'ana')
    const guess = predict(before, { type: 'takeShown', cardId: s.hands.bob[0] })
    expect(guess).not.toHaveProperty('shown')
    expect(guess.hand).toEqual(before.hand)
  })

  it('plays from the deck as an unknown face-down card', () => {
    const guess = predict(viewFor(s, 'ana'), { type: 'playFromDeck', ...at })
    act('ana', { type: 'playFromDeck', ...at })
    const real = viewFor(s, 'ana')
    expect(guess.deckCount).toBe(real.deckCount)
    expect(guess.table.at(-1)).toEqual({ ...real.table.at(-1), id: expect.any(String), provisional: true })
  })

  it('gives each card played from the deck its own id', () => {
    const play = { type: 'playFromDeck', ...at } as const
    const { table } = predict(predict(viewFor(s, 'ana'), play), play)
    expect(new Set(table.map((c) => c.id)).size).toBe(table.length)
  })

  it.each<ClientAction>([
    { type: 'shuffle' }, // not predictable
    { type: 'searchDeck', open: true }, // the deck is secret
    { type: 'searchDeck', open: false }, // not searching
    { type: 'play', cardId: 'nope', ...at, faceUp: true },
    { type: 'move', cardId: 'nope', ...at },
    { type: 'rotate', cardId: 'nope', by: 15 },
    { type: 'moveInHand', cardId: 'nope', index: 0 },
    { type: 'returnPeeked', top: [], bottom: [] },
    { type: 'takeShown', cardId: 'nope' },
    { type: 'stopShowing', owner: 'bob' }, // shows nothing
  ])('changes nothing when it cannot know the result: %j', (action) => {
    const view = viewFor(s, 'ana')
    expect(predict(view, action)).toBe(view)
  })
})
