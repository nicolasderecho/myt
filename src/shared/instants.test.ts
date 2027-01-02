import { beforeEach, describe, expect, it } from 'vitest'
import type { CardKind } from './cards'
import { applyAction, createGame, type Action, type GameState } from './game'
import { logged } from './log'
import { createRng } from './rng'
import { viewFor } from './view'

/** The power of the Anillo de Energía: up to 3 cards of my hand become instants. */
const rng = createRng(8)
const HAND: CardKind[] = ['gema', 'atacar', 'bomba', 'escudo', 'piedra_torre']
let s: GameState
let gem: string, attack: string, bomb: string, shield: string, tower: string

const attempt = (actor: string, action: Action) => applyAction(s, actor, action, rng)
function act(actor: string, action: Action) {
  const r = attempt(actor, action)
  if (!r.ok) throw new Error(`${action.type}: ${r.error}`)
  s = logged(s, r.state, actor, action, 0)
}
const power = (...cardIds: string[]): Action => ({ type: 'useEnergy', cardIds })
const marked = () => viewFor(s, 'ana').hand.filter((c) => c.instant).map((c) => c.id)
const countOf = (id: string, seenBy = 'bob') => viewFor(s, seenBy).players.find((p) => p.id === id)?.instantCount

beforeEach(() => {
  s = createGame(rng, 'expansion')
  act('ana', { type: 'join', name: 'Ana' })
  act('bob', { type: 'join', name: 'Bob' })
  const ids = HAND.map((kind) => s.deck.find((id) => s.cards[id] === kind)!)
  ;[gem, attack, bomb, shield, tower] = ids
  s = {
    ...s,
    deck: s.deck.filter((id) => !ids.includes(id)),
    hands: { ...s.hands, ana: ids },
    players: s.players.map((p) => (p.id === 'ana' ? { ...p, rings: [{ kind: 'energia' }] } : p)),
  }
})

describe('using the power', () => {
  it('marks the cards I choose and spends the ring, all at once', () => {
    act('ana', power(gem, attack))
    expect(marked()).toEqual([gem, attack])
    expect(s.players[0].rings).toEqual([{ kind: 'energia', used: true }])
    expect(s.hands.ana).toHaveLength(5)
  })

  it.each([
    ['the ring was already used', () => (act('ana', power(gem)), attempt('ana', power(attack)))],
    ['I do not have the ring', () => attempt('bob', power(gem))],
    ['a card is not in my hand', () => attempt('ana', power(gem, s.deck[0]))],
    ['a card is repeated', () => attempt('ana', power(gem, gem))],
    ['there are more than 3', () => attempt('ana', power(gem, attack, tower, shield))],
    ['one of them is already an instant', () => {
      const flash = s.deck.find((id) => s.cards[id] === 'flash')!
      s = { ...s, hands: { ...s.hands, ana: [...s.hands.ana, flash] } }
      return attempt('ana', power(gem, flash))
    }],
    ['one of them is a Bomba', () => attempt('ana', power(gem, bomb))],
  ])('is refused if %s', (_, run) => {
    expect(run().ok).toBe(false)
  })

  it('tells the others how many, but never which', () => {
    act('ana', power(gem, attack))
    expect(countOf('ana')).toBe(2)
    act('ana', { type: 'showHand', to: 'bob', cardIds: [gem] })
    const seen = JSON.stringify(viewFor(s, 'bob'))
    expect(seen).not.toContain('"instant"')
    expect(seen).not.toContain(attack)
    expect(s.log?.at(-2)?.text).toBe('usó el Anillo de Energía en 2 cartas')
  })
})

describe('a marked card', () => {
  beforeEach(() => act('ana', power(gem, attack, tower)))

  it('if it is an object, can be consumed from the hand, and everybody is told why', () => {
    act('ana', { type: 'use', cardId: gem })
    expect(s.discard).toEqual([gem])
    expect(s.lastMove).toMatchObject({ how: 'consumed', kind: 'gema', instant: true })
    expect(s.log?.at(-1)?.text).toBe('consumió Gema como instantánea')
    expect(countOf('ana')).toBe(2)
  })

  it('if it is a spell, is used as always, also as an instant', () => {
    act('ana', { type: 'use', cardId: attack })
    expect(s.lastMove).toMatchObject({ how: 'used', instant: true })
  })

  it('if it is an object with nothing to consume, still cannot be consumed', () => {
    expect(attempt('ana', { type: 'use', cardId: tower }).ok).toBe(false)
  })

  it('does not change the others', () => {
    expect(attempt('ana', { type: 'use', cardId: shield }).ok).toBe(false)
  })

  it('is a normal one for whoever steals it, and if it comes back', () => {
    act('ana', { type: 'showHand', to: 'bob', cardIds: [gem] })
    act('bob', { type: 'takeShown', cardId: gem })
    expect(countOf('bob', 'ana')).toBeUndefined()
    expect(attempt('bob', { type: 'use', cardId: gem }).ok).toBe(false)
    act('bob', { type: 'play', cardId: gem, x: 0.5, y: 0.5, faceUp: true })
    act('ana', { type: 'takeToHand', cardId: gem })
    expect(marked()).toEqual([attack, tower])
  })

  it('stays marked if its owner only loses the connection, or arranges the hand', () => {
    act('ana', { type: 'leave' })
    act('ana', { type: 'join', name: 'Ana' })
    act('ana', { type: 'moveInHand', cardId: gem, index: 3 })
    expect(marked().toSorted()).toEqual([gem, attack, tower].toSorted())
  })

  it('is a normal one again if the power is taken back, or in another game', () => {
    const before = s
    act('ana', { type: 'markRing', ring: 'energia', used: false })
    expect(marked()).toEqual([])
    expect(countOf('ana')).toBeUndefined()
    act('ana', power(shield)) // to choose again
    expect(marked()).toEqual([shield])
    s = before
    act('bob', { type: 'reset' })
    expect(countOf('ana')).toBeUndefined()
  })
})

describe('undoing it', () => {
  const canUndo = (who = 'ana') => viewFor(s, who).canUndo

  it('gives the power back, to choose again, and everybody is told', () => {
    act('ana', power(gem, attack))
    expect([canUndo('ana'), canUndo('bob')]).toEqual(['useEnergy', undefined])
    act('ana', { type: 'undo' })
    expect(marked()).toEqual([])
    expect(s.players[0].rings).toEqual([{ kind: 'energia' }])
    expect(canUndo()).toBeUndefined()
    expect(s.lastMove).toMatchObject({ how: 'undone', action: 'useEnergy' })
    expect(s.log?.at(-1)?.text).toBe('deshizo «Anillo de Energía»')
    act('ana', power(shield))
    expect(marked()).toEqual([shield])
  })

  it('keeps what happened in between', () => {
    act('ana', power(gem))
    act('ana', { type: 'draw', count: 1 })
    act('ana', { type: 'discard', cardId: shield })
    const { hands, deck, discard } = s
    act('ana', { type: 'undo' })
    expect(s).toMatchObject({ hands, deck, discard })
  })

  it.each<[string, () => Action]>([
    ['one of the cards was used', () => ({ type: 'use', cardId: gem })],
    ['one of the cards left the hand', () => ({ type: 'play', cardId: attack, x: 0.5, y: 0.5, faceUp: false })],
    ['it was already taken back in the dialog of the rings', () => ({ type: 'markRing', ring: 'energia', used: false })],
    ['the ring was discarded', () => ({ type: 'discardRing', ring: 'energia' })],
    ['another game starts', () => ({ type: 'reset' })],
  ])('is too late if %s', (_, action) => {
    act('ana', power(gem, attack))
    act('ana', action())
    expect(canUndo()).toBeUndefined()
    expect(attempt('ana', { type: 'undo' }).ok).toBe(false)
  })
})
