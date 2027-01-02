import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '../src/shared/chat'
import { applyAction, createGame } from '../src/shared/game'
import { createRng } from '../src/shared/rng'
import { handleClientMessage } from './room-logic'

const rng = createRng(5)
const seated = () => {
  const r = applyAction(createGame(rng), 'ana', { type: 'join', name: 'Ana' }, rng)
  if (!r.ok) throw new Error(r.error)
  return r.state
}

const handle = (raw: string, chat: ChatMessage[] = [], player = 'ana') =>
  handleClientMessage(seated(), chat, player, raw, rng, 50_000)

describe('handleClientMessage', () => {
  it('applies a valid action and returns the new state', () => {
    const msg = JSON.stringify({ type: 'action', action: { type: 'draw', count: 1 } })
    const r = handle(msg)
    expect('state' in r && r.state.hands.ana).toHaveLength(1)
  })

  it('returns an error for invalid messages without touching state', () => {
    expect(handle('garbage')).toMatchObject({ ok: false })
  })

  it('returns an error when the action is not allowed', () => {
    const msg = JSON.stringify({ type: 'action', action: { type: 'flip', cardId: 'c1' } })
    expect(handle(msg)).toEqual({
      ok: false,
      error: 'Esa carta ya no está en la mesa',
    })
  })

  it('returns the sequence number to acknowledge, for accepted and rejected actions', () => {
    const msg = (action: object) => JSON.stringify({ type: 'action', seq: 7, action })
    expect(handle(msg({ type: 'draw', count: 1 }))).toMatchObject({ ok: true, ack: 7 })
    expect(handle(msg({ type: 'flip', cardId: 'c1' }))).toMatchObject({ ok: false, ack: 7 })
  })
})

describe('chat messages', () => {
  const hola = JSON.stringify({ type: 'chat', text: 'hola' })

  it('are signed by the server, and do not touch the game', () => {
    expect(handle(hola)).toEqual({
      ok: true,
      chat: [{ id: 1, player: 'ana', name: 'Ana', seat: 0, text: 'hola', at: 50_000 }],
    })
  })

  it('are refused from somebody without a seat', () => {
    expect(handle(hola, [], 'eva')).toMatchObject({ ok: false })
  })

  it('are refused when one player sends too many, without silencing the others', () => {
    const flood = (player: string) =>
      Array.from({ length: 20 }, (_, i) => ({ id: i + 1, player, name: 'X', seat: 1, text: 'x', at: 49_000 }))
    expect(handle(hola, flood('ana'))).toMatchObject({ ok: false })
    expect(handle(hola, flood('bob'))).toMatchObject({ ok: true })
  })
})

it('logs each move, with its time', () => {
  const r = handle(JSON.stringify({ type: 'action', action: { type: 'draw', count: 1 } }))
  expect('state' in r && r.state.log?.at(-1)).toMatchObject({ name: 'Ana', text: 'robó una carta', at: 50_000 })
})
