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

  it('shows my own hand with card kinds', () => {
    const v = viewFor(s, 'ana')
    expect(v.me).toBe('ana')
    expect(v.hand.map((c) => c.id)).toEqual(s.hands.ana)
    expect(v.hand[0].kind).toBe(s.cards[s.hands.ana[0]])
  })

  it("shows only the card count of other players' hands", () => {
    const v = viewFor(s, 'ana')
    expect(v.players).toEqual([
      { id: 'ana', name: 'Ana', connected: true, handCount: 3 },
      { id: 'bob', name: 'Bob', connected: true, handCount: 3 },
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
      expect(card).toEqual({ id: cardId, x: 0.5, y: 0.5, faceUp: false, rotated: false })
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
})
