import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const player = { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 5 }
const base: PlayerView = {
  me: 'ana', version: 1, game: 'expansion', deckCount: 40, discard: [], table: [],
  players: [{ ...player, rings: [{ kind: 'energia' }] }],
  hand: [{ id: 'a', kind: 'gema' }, { id: 'b', kind: 'atacar' }, { id: 'c', kind: 'bomba' }, { id: 'd', kind: 'escudo' }, { id: 'e', kind: 'fuego' }],
}
function setup(over: Partial<PlayerView> = {}) {
  const send = vi.fn()
  const table = (view: Partial<PlayerView>) => (
    <GameTable view={{ ...base, ...view }} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
  )
  const { rerender } = render(table(over))
  return { send, user: userEvent.setup(), update: (view: Partial<PlayerView>) => rerender(table(view)) }
}
const openRings = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /^Mis anillos/ }))
  return screen.getByRole('button', { name: 'Usar poder' })
}
const picker = () => within(screen.getByRole('dialog', { name: 'Anillo de Energía' }))

it('its power asks for up to 3 cards of my hand', async () => {
  const { send, user } = setup()
  await user.click(await openRings(user))
  expect(send).not.toHaveBeenCalled()
  const cards = ['Gema', 'Atacar', 'Escudo', 'Fuego'].map((name) => picker().getByRole('button', { name }))
  const confirm = () => picker().getByRole('button', { name: /^Usar poder/ })
  expect(confirm()).toBeDisabled()
  for (const card of cards) await user.click(card)
  expect(cards.map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'false'])
  await user.click(cards[1])
  await user.click(confirm())
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'useEnergy', cardIds: ['a', 'd'] })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('lists the Bomba and the cards that are already yellow, but they cannot be chosen', async () => {
  const { user, update } = setup({
    hand: [{ id: 'a', kind: 'gema' }, { id: 'c', kind: 'bomba' }, { id: 'f', kind: 'flash' }],
  })
  await user.click(await openRings(user))
  for (const name of ['Bomba', 'Flash']) {
    const card = picker().getByRole('button', { name })
    expect(card).toHaveAttribute('aria-disabled', 'true')
    await user.click(card)
    expect(card).toHaveAttribute('aria-pressed', 'false')
  }
  expect(picker().getByRole('button', { name: 'Gema' })).not.toHaveAttribute('aria-disabled', 'true')
  expect(picker().getByText(/no se pueden elegir/)).toBeInTheDocument()
  update({ hand: [{ id: 'a', kind: 'gema' }] })
  expect(picker().queryByText(/no se pueden elegir/)).not.toBeInTheDocument()
})

it('cannot be used if none of my cards can be chosen', async () => {
  const { user } = setup({ hand: [{ id: 'c', kind: 'bomba' }, { id: 'f', kind: 'flash' }] })
  expect(await openRings(user)).toBeDisabled()
})

it('cannot be used without cards, and the question goes away with the ring', async () => {
  const { user, update } = setup({ hand: [] })
  expect(await openRings(user)).toBeDisabled()
  update({})
  await user.click(screen.getByRole('button', { name: 'Usar poder' }))
  update({ players: [player] })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('a marked object can be consumed from my hand; the others cannot', async () => {
  const { send, user } = setup({ hand: [{ id: 'a', kind: 'gema', instant: true }, { id: 'd', kind: 'escudo' }] })
  const hand = within(screen.getByRole('region', { name: 'Mi mano' }))
  await user.click(hand.getByRole('button', { name: 'Escudo' }))
  expect(screen.queryByRole('button', { name: 'Consumir' })).not.toBeInTheDocument()
  await user.click(hand.getByRole('button', { name: 'Gema (instantánea)' }))
  await user.click(screen.getByRole('button', { name: 'Consumir' }))
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'use', cardId: 'a' })
})

it('everybody sees how many a player has', () => {
  setup({ players: [player, { ...player, id: 'bob', name: 'Bob', seat: 1, instantCount: 2 }] })
  expect(screen.getByRole('img', { name: 'Cartas en la mano de Bob: 5 (2 instantáneas)' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Mis cartas en la mano: 5' })).toBeInTheDocument()
})
