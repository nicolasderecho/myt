import { beforeEach, describe, expect, it } from 'vitest'
import type { GameId } from './cards'
import { applyAction, createGame, type Action, type GameState } from './game'
import { RINGS_PER_PLAYER, RING_KINDS, RING_LABELS, ringImage, type RingKind } from './rings'
import { logged } from './log'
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

describe('what I can do with my rings', () => {
  const rings = (id: string) => s.players.find((p) => p.id === id)!.rings
  const give = (id: string, ...kinds: RingKind[]) => {
    s = { ...s, players: s.players.map((p) => (p.id === id ? { ...p, rings: kinds.map((kind) => ({ kind })) } : p)) }
  }
  const refused = (actor: string, action: Action) => expect(applyAction(s, actor, action, rng).ok).toBe(false)

  beforeEach(() => {
    sit('expansion', 'ana', 'bob')
    give('ana', 'negacion', 'fuego')
    give('bob', 'energia', 'trucos')
  })

  it('its power is used once, and that can be undone', () => {
    act('ana', { type: 'markRing', ring: 'negacion', used: true })
    expect(rings('ana')).toEqual([{ kind: 'negacion', used: true }, { kind: 'fuego' }])
    act('ana', { type: 'markRing', ring: 'negacion', used: false })
    expect(rings('ana')).toEqual([{ kind: 'negacion' }, { kind: 'fuego' }])
  })

  it('a ring without a Ring Power has nothing to use', () => {
    refused('ana', { type: 'markRing', ring: 'fuego', used: true })
  })

  it('swapping gives one that nobody had, in the same place and not used', () => {
    for (let i = 0; i < 30; i++) {
      give('ana', 'negacion', 'fuego')
      act('ana', { type: 'markRing', ring: 'negacion', used: true })
      act('ana', { type: 'swapRing', ring: 'negacion' })
      const [first, second] = rings('ana')!
      expect(['negacion', 'fuego', 'energia', 'trucos']).not.toContain(first.kind)
      expect(first.used).toBeUndefined()
      expect(second).toEqual({ kind: 'fuego' })
    }
  })

  it('a discarded one can come back to anybody', () => {
    act('ana', { type: 'discardRing', ring: 'negacion' })
    expect(rings('ana')).toEqual([{ kind: 'fuego' }])
    const seen = new Set<RingKind>()
    for (let i = 0; i < 60; i++) {
      give('bob')
      act('bob', { type: 'takeRing' })
      seen.add(rings('bob')![0].kind)
    }
    expect(seen).toContain('negacion')
    expect(seen).not.toContain('fuego')
  })

  it('taking one works before the game starts, up to 2', () => {
    sit('expansion', 'ana')
    act('ana', { type: 'takeRing' })
    act('ana', { type: 'takeRing' })
    expect(new Set(rings('ana')!.map((r) => r.kind)).size).toBe(2)
    refused('ana', { type: 'takeRing' })
  })

  it.each<Action>([
    { type: 'markRing', ring: 'energia', used: true },
    { type: 'swapRing', ring: 'energia' },
    { type: 'discardRing', ring: 'energia' },
  ])('the rings of others are not mine to touch: $type', (action) => refused('ana', action))

  describe('the counter of Posibilidades: a free card every 3 turns', () => {
    const count = (by: 1 | -1) => act('ana', { type: 'changeRingCounter', ring: 'posibilidades', by })
    beforeEach(() => give('ana', 'posibilidades', 'fuego'))

    it('goes 1, 2, 3 and starts again', () => {
      const seen = [1, 2, 3, 4].map(() => {
        count(1)
        return rings('ana')![0].counter
      })
      expect(seen).toEqual([1, 2, 3, 1])
    })

    it('goes back, but not below zero', () => {
      count(1)
      count(-1)
      expect(rings('ana')![0].counter).toBe(0)
      refused('ana', { type: 'changeRingCounter', ring: 'posibilidades', by: -1 })
    })

    it('using its power does not touch it, nor the other way round', () => {
      count(1)
      act('ana', { type: 'markRing', ring: 'posibilidades', used: true })
      count(1)
      expect(rings('ana')![0]).toEqual({ kind: 'posibilidades', used: true, counter: 2 })
      act('ana', { type: 'markRing', ring: 'posibilidades', used: false })
      expect(rings('ana')![0]).toEqual({ kind: 'posibilidades', counter: 2 })
    })

    it('no other ring has one, and only its owner changes it', () => {
      refused('ana', { type: 'changeRingCounter', ring: 'fuego', by: 1 })
      refused('bob', { type: 'changeRingCounter', ring: 'posibilidades', by: 1 })
    })
  })

  describe('Trucos copies a ring of another player', () => {
    const copy = (ring: RingKind | null): Action => ({ type: 'copyRing', ring })
    const count = (by: 1 | -1): Action => ({ type: 'changeRingCounter', ring: 'trucos', by })
    beforeEach(() => {
      give('ana', 'trucos', 'fuego')
      give('bob', 'energia', 'posibilidades')
    })

    it('until it copies another one, or none', () => {
      act('ana', copy('energia'))
      expect(rings('ana')).toEqual([{ kind: 'trucos', copies: 'energia' }, { kind: 'fuego' }])
      expect(viewFor(s, 'bob').players.find((p) => p.id === 'ana')?.rings?.[0].copies).toBe('energia')
      act('ana', copy('posibilidades'))
      expect(rings('ana')![0].copies).toBe('posibilidades')
      act('ana', copy(null))
      expect(rings('ana')![0]).toEqual({ kind: 'trucos' })
    })

    it('but not one of mine, one that nobody has, or without having Trucos', () => {
      refused('ana', copy('fuego'))
      refused('ana', copy('trucos'))
      refused('ana', copy('sombras'))
      refused('bob', copy('fuego'))
    })

    it('without its Ring Power', () => {
      act('ana', copy('energia'))
      refused('ana', { type: 'markRing', ring: 'trucos', used: true })
    })

    it('with its own counter if it is Posibilidades, lost when it copies another one', () => {
      refused('ana', count(1))
      act('ana', copy('posibilidades'))
      act('ana', count(1))
      act('ana', count(1))
      act('ana', copy('posibilidades')) // the same one: nothing changes
      expect(rings('ana')![0].counter).toBe(2)
      expect(rings('bob')![1].counter).toBeUndefined()
      act('ana', copy('energia'))
      refused('ana', count(1))
      act('ana', copy('posibilidades'))
      act('ana', count(1))
      expect(rings('ana')![0].counter).toBe(1)
    })

    it('and keeps the copy if its owner changes that ring', () => {
      act('ana', copy('energia'))
      act('bob', { type: 'discardRing', ring: 'energia' })
      expect(rings('ana')![0].copies).toBe('energia')
    })

    it.each([
      ['energia' as const, 'copió el Anillo de Energía con el Anillo de los Trucos'],
      [null, 'dejó de copiar con el Anillo de los Trucos'],
    ])('and it is written in the log: %s', (ring, text) => {
      act('ana', copy('posibilidades'))
      const before = s
      act('ana', copy(ring))
      expect(logged(before, s, 'ana', copy(ring), 0).log?.at(-1)?.text).toBe(text)
    })
  })

  it('leaving for good gives them back', () => {
    act('bob', { type: 'giveUpSeat' })
    act('ana', { type: 'start' })
    expect(rings('ana')).toHaveLength(2)
  })

  it('in the base game nobody can take one', () => {
    sit('base', 'ana')
    refused('ana', { type: 'takeRing' })
  })
})

it('the base game has no rings', () => {
  sit('base', 'ana', 'bob')
  act('ana', { type: 'start' })
  expect(JSON.stringify(viewFor(s, 'ana'))).not.toContain('rings')
})
