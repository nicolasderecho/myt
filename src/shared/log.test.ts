import { describe, expect, it } from 'vitest'
import { CARD_LABELS, type CardKind } from './cards'
import { applyAction, createGame, type Action, type GameState } from './game'
import { logged, MAX_LOG_ENTRIES, mergeLog } from './log'
import { createRng } from './rng'

const rng = createRng(4)
function act(s: GameState, actor: string, action: Action, now = 0): GameState {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(`${action.type}: ${r.error}`)
  return logged(s, r.state, actor, action, now)
}
/** Ana with these cards in her hand, which Bob doesn't know. */
function table(...hand: CardKind[]) {
  let s = createGame(rng, 'expansion')
  s = act(act(s, 'ana', { type: 'join', name: 'Ana' }), 'bob', { type: 'join', name: 'Bob' })
  const ids: string[] = []
  for (const kind of hand) ids.push(s.deck.find((id) => s.cards[id] === kind && !ids.includes(id))!)
  s = { ...s, log: [], deck: s.deck.filter((id) => !ids.includes(id)), hands: { ...s.hands, ana: ids } }
  return { s, ids }
}
const lines = (s: GameState) => (s.log ?? []).map((e) => `${e.name} ${e.text}`)
const at = { x: 0.5, y: 0.5 }

describe('the log of moves', () => {
  it('says who did what, and when', () => {
    const s = act(table().s, 'ana', { type: 'shuffle' }, 7_000)
    expect(s.log).toMatchObject([{ player: 'ana', name: 'Ana', seat: 0, text: 'barajó el mazo', at: 7_000 }])
  })

  it('names a card only when everybody saw it', () => {
    const { s, ids: [gem, potion, books] } = table('gema', 'anulador', 'libros')
    let t = act(s, 'ana', { type: 'play', cardId: gem, ...at, faceUp: true })
    t = act(t, 'ana', { type: 'play', cardId: potion, ...at, faceUp: false })
    t = act(t, 'bob', { type: 'takeToHand', cardId: potion })
    t = act(t, 'bob', { type: 'takeToHand', cardId: gem })
    t = act(t, 'ana', { type: 'returnToDeck', cardId: books, position: 'bottom' })
    expect(lines(t)).toEqual([
      `Ana jugó ${CARD_LABELS.gema}`,
      'Ana jugó una carta boca abajo',
      'Bob tomó una carta boca abajo de la mesa',
      `Bob tomó ${CARD_LABELS.gema} de la mesa`,
      'Ana puso una carta abajo del mazo',
    ])
  })

  it('does not say which card was taken from the discard pile, nor from a search of the deck', () => {
    const { s, ids: [gem] } = table('gema')
    let t = act(s, 'ana', { type: 'discard', cardId: gem })
    t = act(t, 'bob', { type: 'takeToHand', cardId: gem })
    t = act(t, 'bob', { type: 'searchDeck', open: true })
    t = act(t, 'bob', { type: 'takeToHand', cardId: t.deck[3] })
    t = act(t, 'bob', { type: 'searchDeck', open: false })
    expect(lines(t)).toEqual([
      `Ana descartó ${CARD_LABELS.gema}`,
      'Bob tomó una carta del descarte',
      'Bob buscó en el mazo',
      'Bob tomó una carta del mazo',
    ])
  })

  it('joins what is repeated in a row by the same player', () => {
    const { s } = table()
    let t = act(s, 'ana', { type: 'draw', count: 1 }, 1)
    t = act(t, 'ana', { type: 'draw', count: 2 }, 2)
    expect(lines(t)).toEqual(['Ana robó 3 cartas'])
    expect(t.log![0].at).toBe(2)
    t = act(t, 'bob', { type: 'draw', count: 1 })
    t = act(t, 'ana', { type: 'draw', count: 1 })
    t = act(t, 'ana', { type: 'askToken', token: 'orb' })
    t = act(t, 'ana', { type: 'askToken', token: 'orb' })
    t = act(t, 'ana', { type: 'askToken', token: 'gem' })
    expect(lines(t).slice(1)).toEqual(['Bob robó una carta', 'Ana robó una carta', 'Ana tomó 2 orbes', 'Ana tomó una gema'])
  })

  it('leaves out what is not a move, and who only loses the connection', () => {
    const { s, ids: [gem] } = table('gema', 'anulador')
    let t = act(s, 'ana', { type: 'moveInHand', cardId: gem, index: 1 })
    t = act(t, 'ana', { type: 'leave' })
    t = act(t, 'ana', { type: 'join', name: 'Ana' })
    expect(lines(t)).toEqual([])
    t = act(t, 'ana', { type: 'play', cardId: gem, ...at, faceUp: false })
    t = act(t, 'ana', { type: 'move', cardId: gem, x: 0, y: 0 })
    t = act(t, 'ana', { type: 'rotate', cardId: gem, by: 15 })
    expect(lines(t)).toHaveLength(1)
  })

  it('keeps the name of who left', () => {
    const { s } = table()
    const t = act(act(s, 'bob', { type: 'rename', name: 'Beto' }), 'bob', { type: 'giveUpSeat' })
    expect(lines(t)).toEqual(['Bob ahora se llama Beto', 'Beto dejó la mesa'])
  })

  it('survives a new game and an undo', () => {
    let t = act(table().s, 'ana', { type: 'start', first: 'bob' })
    t = act(t, 'ana', { type: 'shuffle' })
    t = act(t, 'ana', { type: 'undo' })
    t = act(t, 'bob', { type: 'pass', player: 'bob' })
    expect(lines(t)).toEqual([
      'Ana inició una partida. Empieza Bob',
      'Ana barajó el mazo',
      'Ana deshizo «Barajar»',
      'Bob terminó su turno',
    ])
  })

  it('keeps only the last ones', () => {
    let t = table().s
    for (let i = 0; i < MAX_LOG_ENTRIES + 5; i++) t = act(t, i % 2 ? 'ana' : 'bob', { type: 'askToken', token: 'orb' })
    expect(t.log).toHaveLength(MAX_LOG_ENTRIES)
  })
})

describe('mergeLog: what the page does with the new entries', () => {
  const entry = (id: number, text: string) => ({ id, player: 'a', name: 'A', seat: 0, text, at: 0 })
  it('adds the new ones, and replaces the one that grew', () => {
    expect(mergeLog([entry(1, 'x'), entry(2, 'robó una carta')], [entry(2, 'robó 2 cartas'), entry(3, 'y')])).toEqual([
      entry(1, 'x'), entry(2, 'robó 2 cartas'), entry(3, 'y'),
    ])
  })
})

/** Whatever the players do, a secret can't be in the log. */
it('in random games, every card it names was in view of everybody', () => {
  const labels = Object.entries(CARD_LABELS) as [CardKind, string][]
  const publicKinds = (s: GameState) =>
    new Set([...s.discard, ...s.table.filter((c) => c.faceUp).map((c) => c.id)].map((id) => s.cards[id]))
  const random = createRng(11)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]
  let named = 0
  let s = table().s
  for (let i = 0; i < 4_000; i++) {
    const actor = pick(['ana', 'bob'])
    const cardId = pick(Object.keys(s.cards))
    const action = pick<Action>([
      { type: 'draw', count: 1 },
      { type: 'play', cardId, ...at, faceUp: random() < 0.5 },
      { type: 'playFromDeck', ...at },
      { type: 'flip', cardId },
      { type: 'discard', cardId },
      { type: 'use', cardId },
      { type: 'takeToHand', cardId },
      { type: 'returnToDeck', cardId, position: pick(['top', 'bottom'] as const) },
      { type: 'changeLifeGems', cardId, by: 1 },
      { type: 'changeCounter', cardId, by: 1 },
      { type: 'searchDeck', open: random() < 0.5 },
      { type: 'recycleDiscard' },
      { type: 'addBarrier' },
      { type: 'undo' },
    ])
    const r = applyAction(s, actor, action, random)
    if (!r.ok) continue
    const next = logged(s, r.state, actor, action, i)
    const entry = next.log?.at(-1)
    if (entry && entry !== s.log?.at(-1)) {
      const seen = new Set([...publicKinds(s), ...publicKinds(next)])
      for (const [kind, label] of labels) {
        if (!entry.text.includes(label)) continue
        // A label can be inside a longer one.
        if (labels.some(([k, other]) => k !== kind && other !== label && other.includes(label) && entry.text.includes(other))) continue
        named++
        expect(labels.filter(([, l]) => l === label).some(([k]) => seen.has(k)), entry.text).toBe(true)
      }
    }
    s = next
  }
  expect(named).toBeGreaterThan(100) // it did check something
})
