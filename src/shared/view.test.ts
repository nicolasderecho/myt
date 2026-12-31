import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from './game'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(9)
function act(s: GameState, actor: string, action: Action) {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  return r.state
}

describe('viewFor — what each player is allowed to see', () => {
  let s: GameState

  beforeEach(() => {
    s = createGame(rng)
    s = act(s, 'ana', { type: 'join', name: 'Ana' })
    s = act(s, 'bob', { type: 'join', name: 'Bob' })
    s = act(s, 'ana', { type: 'deal', count: 3 })
  })

  it('says which game it is, also in rooms saved before there was a choice', () => {
    expect(viewFor(createGame(rng, 'expansion'), 'ana').game).toBe('expansion')
    expect(viewFor({ ...s, game: undefined }, 'ana').game).toBe('base')
  })

  it('shows my own hand with card kinds', () => {
    const v = viewFor(s, 'ana')
    expect(v.me).toBe('ana')
    expect(v.hand.map((c) => c.id)).toEqual(s.hands.ana)
    expect(v.hand[0].kind).toBe(s.cards[s.hands.ana[0]])
  })

  it("shows only the card count of other players' hands", () => {
    const v = viewFor(s, 'ana')
    expect(v.players).toEqual([
      { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 3 },
      { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 3 },
    ])
    expect(JSON.stringify(v)).not.toContain(s.hands.bob[0])
  })

  it('shows only the deck size, never its order or contents', () => {
    const v = viewFor(s, 'ana')
    expect(v.deckCount).toBe(34)
    expect(JSON.stringify(v)).not.toContain(`"${s.deck[0]}"`)
  })

  it('hides the kind of face-down table cards from everyone', () => {
    const cardId = s.hands.ana[0]
    s = act(s, 'ana', { type: 'play', cardId, x: 0.5, y: 0.5, faceUp: false })
    for (const who of ['ana', 'bob']) {
      const [card] = viewFor(s, who).table
      expect(card).toEqual({ id: cardId, x: 0.5, y: 0.5, faceUp: false, rotation: 0 })
      expect(card).not.toHaveProperty('kind')
    }
  })

  it('shows the kind of face-up table cards', () => {
    const cardId = s.hands.ana[0]
    s = act(s, 'ana', { type: 'play', cardId, x: 0, y: 0, faceUp: true })
    expect(viewFor(s, 'bob').table[0].kind).toBe(s.cards[cardId])
  })

  it('shows the full discard pile (it is public)', () => {
    const cardId = s.hands.bob[0]
    s = act(s, 'bob', { type: 'discard', cardId })
    expect(viewFor(s, 'ana').discard).toEqual([{ id: cardId, kind: s.cards[cardId] }])
  })

  describe('while a player searches the deck', () => {
    beforeEach(() => {
      s = act(s, 'ana', { type: 'searchDeck', open: true })
    })

    it('shows the searcher every deck card with its kind, next card to draw first', () => {
      const shown = viewFor(s, 'ana').deckSearch!
      expect(shown).toHaveLength(s.deck.length)
      for (const c of shown) expect(c.kind).toBe(s.cards[c.id])

      const after = act(s, 'ana', { type: 'draw', count: 3 })
      expect(after.hands.ana.slice(-3)).toEqual(shown.slice(0, 3).map((c) => c.id))
    })

    it('shows the new order after a shuffle', () => {
      const ids = (state: GameState) => viewFor(state, 'ana').deckSearch!.map((c) => c.id)
      const shuffled = act(s, 'bob', { type: 'shuffle' })
      expect(ids(shuffled)).not.toEqual(ids(s))
      expect(ids(shuffled).toSorted()).toEqual(ids(s).toSorted())
    })

    it('leaks nothing to other players, but tells them who is searching', () => {
      const v = viewFor(s, 'bob')
      expect(v).not.toHaveProperty('deckSearch')
      for (const id of s.deck) expect(JSON.stringify(v)).not.toContain(`"${id}"`)
      expect(v.players.find((p) => p.id === 'ana')?.searchingDeck).toBe(true)
    })

    it('hides the deck again when the search ends', () => {
      s = act(s, 'ana', { type: 'searchDeck', open: false })
      expect(viewFor(s, 'ana')).not.toHaveProperty('deckSearch')
    })
  })

  it('shows the first cards of the deck only to who is looking at them', () => {
    const top = s.deck.slice(-3).reverse()
    s = act(s, 'ana', { type: 'peekDeck', count: 3 })
    const mine = viewFor(s, 'ana')
    expect(mine.peek).toEqual(top.map((id) => ({ id, kind: s.cards[id] })))
    expect(mine.deckCount).toBe(31)
    for (const id of s.deck) expect(JSON.stringify(mine)).not.toContain(`"${id}"`)

    const others = viewFor(s, 'bob')
    expect(others).not.toHaveProperty('peek')
    for (const id of top) expect(JSON.stringify(others)).not.toContain(`"${id}"`)
    expect(others.players.find((p) => p.id === 'ana')?.peekCount).toBe(3)
  })

  it('shows my cards only to the player I show them to, and not the ones I leave out', () => {
    s = act(s, 'eva', { type: 'join', name: 'Eva' })
    const [a, b, hidden] = s.hands.ana
    s = act(s, 'ana', { type: 'showHand', to: 'bob', cardIds: [a, b] })
    s = act(s, 'ana', { type: 'draw', count: 1 })

    const bob = viewFor(s, 'bob')
    expect(bob.shown).toEqual([{ from: 'ana', cards: [a, b].map((id) => ({ id, kind: s.cards[id] })) }])
    for (const id of [hidden, s.hands.ana[3]]) expect(JSON.stringify(bob)).not.toContain(`"${id}"`)

    const eva = viewFor(s, 'eva')
    expect(eva).not.toHaveProperty('shown')
    for (const id of s.hands.ana) expect(JSON.stringify(eva)).not.toContain(`"${id}"`)
    expect(eva.players.find((p) => p.id === 'ana')?.showing).toEqual({ to: 'bob', count: 2 })

    s = act(s, 'bob', { type: 'stopShowing', owner: 'ana' })
    expect(viewFor(s, 'bob')).not.toHaveProperty('shown')
    expect(JSON.stringify(viewFor(s, 'bob'))).not.toContain(`"${a}"`)
  })

  it('shows the orbs and gems of everybody: they are public', () => {
    s = act(s, 'ana', { type: 'askToken', token: 'orb' })
    expect(viewFor(s, 'bob').players.find((p) => p.id === 'ana')?.tokens).toEqual({ orb: 1, gem: 0 })
  })

  it('does not reveal a card dragged from the deck to the table', () => {
    const top = s.deck.at(-1)!
    s = act(s, 'ana', { type: 'playFromDeck', x: 0.5, y: 0.5 })
    for (const who of ['ana', 'bob']) {
      expect(viewFor(s, who).table[0]).toEqual({ id: top, x: 0.5, y: 0.5, faceUp: false, rotation: 0 })
    }
  })
})
