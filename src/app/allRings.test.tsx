import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

async function open(game: PlayerView['game'] = 'expansion') {
  const send = vi.fn()
  const view: PlayerView = {
    me: 'ana',
    version: 1,
    game,
    players: [
      { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0, rings: [{ kind: 'fuego' }] },
      { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0, rings: [{ kind: 'negacion', used: true }] },
    ],
    hand: [],
    deckCount: 50,
    discard: [],
    table: [],
  }
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Menú' }))
  return { send, user }
}
const openRings = async () => {
  const opened = await open()
  await opened.user.click(screen.getByRole('menuitem', { name: 'Ver anillos' }))
  return opened
}
const dialog = () => within(screen.getByRole('dialog'))

it('shows the 10 rings, and who has each one', async () => {
  await openRings()
  expect(screen.getByRole('dialog', { name: 'Todos los anillos' })).toBeInTheDocument()
  expect(dialog().getAllByRole('listitem')).toHaveLength(10)
  expect(dialog().getByRole('button', { name: 'Anillo de Fuego, mío' })).toBeInTheDocument()
  expect(dialog().getByRole('button', { name: 'Anillo de Negación (poder usado), de Bob' })).toBeInTheDocument()
  expect(dialog().getByRole('button', { name: 'Anillo de Velocidad' })).toBeInTheDocument()
})

it('reads one large, and goes back to where I was', async () => {
  const { send, user } = await openRings()
  await user.click(dialog().getByRole('button', { name: 'Anillo de Velocidad' }))
  expect(screen.getByRole('dialog', { name: 'Anillo de Velocidad' })).toBeInTheDocument()
  expect(dialog().getByRole('img', { name: 'Anillo de Velocidad' })).toHaveAttribute('src', '/rings/velocidad.webp')
  await user.click(dialog().getByRole('button', { name: 'Volver' }))
  expect(dialog().getByRole('button', { name: 'Anillo de Velocidad' })).toHaveFocus()
  expect(send).not.toHaveBeenCalled()
})

it('only reads: even mine have no actions here', async () => {
  const { user } = await openRings()
  await user.click(dialog().getByRole('button', { name: /^Anillo de Fuego/ }))
  expect(dialog().getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Volver', 'Cerrar'])
})

it('Escape, or "back" on a phone, goes from one ring to the list instead of closing everything', async () => {
  const { user } = await openRings()
  await user.click(dialog().getByRole('button', { name: 'Anillo de Velocidad' }))
  const cancel = () => fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(cancel()).toBe(false) // prevented: the browser doesn't close it
  expect(dialog().getAllByRole('listitem')).toHaveLength(10)
  expect(cancel()).toBe(true)
})

it('is not in the menu of the base game', async () => {
  await open('base')
  expect(screen.queryByRole('menuitem', { name: 'Ver anillos' })).toBeNull()
})
