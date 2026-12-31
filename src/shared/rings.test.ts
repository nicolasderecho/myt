import { beforeEach, describe, expect, it } from 'vitest'
import type { GameId } from './cards'
import { applyAction, createGame, type Action, type GameState } from './game'
import { RINGS_PER_PLAYER, RING_KINDS, RING_LABELS, ringImage } from './rings'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(21)
let s: GameState
const act = (actor: string, action: Action) => {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
const sit = (game: GameId, ...ids: string[]) => {
  s = createGame(rng, game)
  for (const id of ids) act(id, { type: 'join', name: id })
}
const ringsOf = (id: string) => s.players.find((p) => p.id === id)?.rings?.map((r) => r.kind)

describe('the rings', () => {
  it('are 10, each with a name and its images', () => {
    expect(RING_KINDS).toHaveLength(10)
    const files = Object.keys(import.meta.glob('../../public/rings/**/*.webp')).map((f) => f.replace('../../public', ''))
    for (const kind of RING_KINDS) {
      expect(RING_LABELS[kind]).toMatch(/^Anillo de /)
      expect(files).toContain(ringImage(kind, 'icon'))
      expect(files).toContain(ringImage(kind, 'large'))
    }
  })
})

describe('in the expansion', () => {
  beforeEach(() => sit('expansion', 'ana', 'bob', 'caro', 'dani'))

  it('nobody has any before the game starts', () => {
    expect(s.players.every((p) => p.rings === undefined)).toBe(true)
  })

  it('starting gives 2 to each player, and no ring is in two places', () => {
    act('ana', { type: 'start' })
    for (const p of s.players) expect(p.rings).toHaveLength(RINGS_PER_PLAYER)
    expect(new Set(s.players.flatMap((p) => ringsOf(p.id))).size).toBe(8)
  })

  it('gives none to a player who is away', () => {
    act('dani', { type: 'leave' })
    act('ana', { type: 'start' })
    expect(ringsOf('dani')).toBeUndefined()
  })

  it('they are random, also from one game to the next', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      act('ana', { type: 'start' })
      ringsOf('ana')!.forEach((kind) => seen.add(kind))
    }
    expect(seen.size).toBe(RING_KINDS.length)
  })

  it('everybody sees them', () => {
    act('ana', { type: 'start' })
    const bob = viewFor(s, 'ana').players.find((p) => p.id === 'bob')
    expect(bob?.rings?.map((r) => r.kind)).toEqual(ringsOf('bob'))
  })

  it('"Reiniciar" takes them away', () => {
    act('ana', { type: 'start' })
    act('ana', { type: 'reset' })
    expect(ringsOf('ana')).toBeUndefined()
  })

  it('keep the seat of an absent player, like orbs and gems', () => {
    act('ana', { type: 'start' })
    act('dani', { type: 'leave' })
    s = { ...s, hands: { ...s.hands, dani: [] }, barriers: { ...s.barriers, dani: [] } }
    expect(applyAction(s, 'eva', { type: 'join', name: 'Eva' }, rng).ok).toBe(false)
  })
})

it('the base game has no rings', () => {
  sit('base', 'ana', 'bob')
  act('ana', { type: 'start' })
  expect(JSON.stringify(viewFor(s, 'ana'))).not.toContain('rings')
})
