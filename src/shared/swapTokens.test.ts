import { beforeEach, expect, it } from 'vitest'
import type { GameId } from './cards'
import { applyAction, createGame, type Action, type GameState } from './game'
import { createRng } from './rng'
import { tokensOf, type Tokens } from './tokens'

const rng = createRng(31)
let s: GameState
const act = (actor: string, action: Action) => {
  const r = applyAction(s, actor, action, rng)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
const has = (id: string) => tokensOf(s.players.find((p) => p.id === id))
const sit = (game: GameId, tokens: Record<string, Tokens | undefined>) => {
  s = createGame(rng, game)
  for (const id of Object.keys(tokens)) act(id, { type: 'join', name: id })
  s = { ...s, players: s.players.map((p) => ({ ...p, tokens: tokens[p.id] })) }
}

beforeEach(() => sit('expansion', { ana: { orb: 1, gem: 0 }, bob: { orb: 5, gem: 2 }, caro: undefined }))

it('swaps all the orbs and gems of two players, and nobody else notices', () => {
  act('ana', { type: 'swapTokens', with: 'bob' })
  expect([has('ana'), has('bob'), has('caro')]).toEqual([{ orb: 5, gem: 2 }, { orb: 1, gem: 0 }, { orb: 0, gem: 0 }])
})

it('works with somebody who never had any', () => {
  act('caro', { type: 'swapTokens', with: 'bob' })
  expect([has('caro'), has('bob')]).toEqual([{ orb: 5, gem: 2 }, { orb: 0, gem: 0 }])
})

it('doing it again undoes it', () => {
  act('ana', { type: 'swapTokens', with: 'bob' })
  act('bob', { type: 'swapTokens', with: 'ana' })
  expect([has('ana'), has('bob')]).toEqual([{ orb: 1, gem: 0 }, { orb: 5, gem: 2 }])
})

it.each(['ana', 'nobody'])('is refused with %s', (other) => {
  expect(applyAction(s, 'ana', { type: 'swapTokens', with: other }, rng).ok).toBe(false)
})

it('is not in the base game, which has no Balanza', () => {
  sit('base', { ana: { orb: 1, gem: 0 }, bob: undefined })
  expect(applyAction(s, 'ana', { type: 'swapTokens', with: 'bob' }, rng).ok).toBe(false)
})
