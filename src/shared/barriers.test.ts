import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from './game'
import { createRng } from './rng'
import { areaOf } from './seats'
import { viewFor } from './view'

const rng = createRng(11)
let s: GameState
const act = (actor: string, action: Action) => {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
const everyCard = () =>
  [s.deck, s.discard, s.table.map((c) => c.id), ...Object.values(s.hands), ...Object.values(s.barriers ?? {})].flat()
const expectNoCardLost = () => expect(everyCard().toSorted()).toEqual(Object.keys(s.cards).toSorted())

beforeEach(() => {
  s = createGame(rng)
  for (const id of ['ana', 'bob']) act(id, { type: 'join', name: id })
})

describe('starting a game', () => {
  it('shuffles, gives 3 cards to each player and sets 2 aside as their barriers', () => {
    const before = [...s.deck]
    act('ana', { type: 'start' })
    for (const id of ['ana', 'bob']) {
      expect(s.hands[id]).toHaveLength(3)
      expect(s.barriers?.[id]).toHaveLength(2)
    }
    expect(s.deck).toHaveLength(30)
    expect(s.deck).not.toEqual(before.slice(0, 30))
    expectNoCardLost()
  })

  it('in the middle of another one, gathers everything first', () => {
    act('ana', { type: 'start' })
    act('ana', { type: 'play', cardId: s.hands.ana[0], x: 0.5, y: 0.5, faceUp: true })
    act('bob', { type: 'discard', cardId: s.hands.bob[0] })
    act('bob', { type: 'askToken', token: 'gem' })
    act('bob', { type: 'peekDeck', count: 3 })
    act('ana', { type: 'start' })
    expect(s).toMatchObject({ table: [], discard: [], peeks: {} })
    expect(s.players.every((p) => !p.tokens)).toBe(true)
    expect(s.deck).toHaveLength(30)
    expectNoCardLost()
  })

  it('leaves out who is away: they have no barriers, which is not the same as zero', () => {
    act('bob', { type: 'leave' })
    act('ana', { type: 'start' })
    expect(s.hands.bob).toEqual([])
    const [ana, bob] = viewFor(s, 'ana').players
    expect(ana.barrierCount).toBe(2)
    expect(bob).not.toHaveProperty('barrierCount')
  })

  it('tells everyone that it is a new game', () => {
    const number = () => viewFor(s, 'bob').gameNumber
    act('ana', { type: 'start' })
    const first = number()
    act('ana', { type: 'draw', count: 1 })
    expect(number()).toBe(first)
    act('ana', { type: 'start' })
    const second = number()
    expect(second).not.toBe(first)
    act('ana', { type: 'reset' }) // the next one may be started by hand
    expect([first, second]).not.toContain(number())
  })
})

describe('barriers', () => {
  beforeEach(() => act('ana', { type: 'start' }))

  it('are secret for everyone, also for their owner', () => {
    for (const viewer of ['ana', 'bob']) {
      const sent = JSON.stringify(viewFor(s, viewer))
      for (const id of Object.values(s.barriers!).flat()) expect(sent).not.toContain(`"${id}"`)
    }
  })

  it.each<[string, () => void]>([
    ['they leave', () => act('bob', { type: 'giveUpSeat' })],
    [
      'they are removed',
      () => {
        act('bob', { type: 'leave' })
        act('ana', { type: 'removePlayer', playerId: 'bob' })
      },
    ],
  ])('go to the table face down with the hand when %s', (_, go) => {
    const cards = [...s.hands.bob, ...s.barriers!.bob]
    go()
    expect(s.table.map((c) => c.id)).toEqual(cards)
    expect(s.table.every((c) => !c.faceUp && c.y < areaOf(1).y + 0.5)).toBe(true)
    expect(s.barriers).not.toHaveProperty('bob')
    expectNoCardLost()
  })

  it('stay with someone who is away, and keep their seat in a full room', () => {
    for (const cardId of s.hands.bob) act('bob', { type: 'discard', cardId })
    act('bob', { type: 'leave' })
    for (const id of ['eva', 'leo']) act(id, { type: 'join', name: id })
    expect(applyAction(s, 'zoe', { type: 'join', name: 'zoe' }, rng).ok).toBe(false)
    act('bob', { type: 'join', name: 'bob' })
    expect(s.barriers?.bob).toHaveLength(2)
  })

  it('go back to the deck in a reset', () => {
    act('bob', { type: 'reset' })
    expect(s.deck).toHaveLength(40)
    expect(viewFor(s, 'ana').players[0]).not.toHaveProperty('barrierCount')
  })
})

describe('adding a barrier', () => {
  it('sets the top card of the deck aside, also in a game started by hand', () => {
    const top = s.deck.at(-1)
    act('ana', { type: 'addBarrier' })
    act('ana', { type: 'addBarrier' })
    expect(s.barriers!.ana).toHaveLength(2)
    expect(s.barriers!.ana).toContain(top)
    expect(s.deck).toHaveLength(38)
    expect(s.hands.ana).toEqual([])
    const [ana, bob] = viewFor(s, 'bob').players
    expect(ana.barrierCount).toBe(2)
    expect(bob).not.toHaveProperty('barrierCount')
    expectNoCardLost()
  })

  it('tells nobody which card it is', () => {
    act('ana', { type: 'addBarrier' })
    for (const viewer of ['ana', 'bob']) expect(JSON.stringify(viewFor(s, viewer))).not.toContain(`"${s.barriers!.ana[0]}"`)
  })

  it('undoes a broken barrier: the next one to break is the same', () => {
    act('ana', { type: 'start' })
    for (let i = 0; i < 6; i++) act('ana', { type: 'askToken', token: 'gem' })
    const before = s.barriers
    act('ana', { type: 'breakBarrier' })
    const cardId = s.hands.ana.at(-1)!
    act('ana', { type: 'returnToDeck', cardId, position: 'top' })
    act('ana', { type: 'addBarrier' })
    expect(s.barriers).toEqual(before)
    act('ana', { type: 'breakBarrier' })
    expect(s.hands.ana.at(-1)).toBe(cardId)
  })

  it('needs a card in the deck', () => {
    act('ana', { type: 'draw', count: 40 })
    expect(applyAction(s, 'ana', { type: 'addBarrier' }, rng).ok).toBe(false)
  })
})

describe('breaking a barrier', () => {
  const gems = (n: number) => {
    for (let i = 0; i < n; i++) act('ana', { type: 'askToken', token: 'gem' })
  }
  const tryIt = () => applyAction(s, 'ana', { type: 'breakBarrier' }, rng)

  it('costs 3 gems, and one of my barriers goes to my hand', () => {
    act('ana', { type: 'start' })
    gems(4)
    const { hands, barriers } = s
    act('ana', { type: 'breakBarrier' })
    expect(s.barriers!.ana).toHaveLength(1)
    expect(barriers!.ana).toContain(s.hands.ana.at(-1))
    expect(s.hands.ana.slice(0, -1)).toEqual(hands.ana)
    expect(s.players[0].tokens).toEqual({ orb: 0, gem: 1 })
    expect(s.barriers!.bob).toHaveLength(2)
    expectNoCardLost()
  })

  it('needs 3 gems, and a barrier', () => {
    gems(3)
    expect(tryIt().ok).toBe(false) // the game has not started
    act('ana', { type: 'start' }) // which takes the gems away
    gems(2)
    expect(tryIt().ok).toBe(false)
    gems(7)
    act('ana', { type: 'breakBarrier' })
    act('ana', { type: 'breakBarrier' })
    expect(viewFor(s, 'bob').players[0].barrierCount).toBe(0)
    expect(tryIt().ok).toBe(false)
  })
})
