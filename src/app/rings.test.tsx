import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const ana = { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0 }
const bob = { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0 }

function setup(players: PlayerView['players']) {
  const view: PlayerView = { me: 'ana', version: 1, players, hand: [], deckCount: 50, discard: [], table: [] }
  const table = (v: PlayerView) => <GameTable view={v} send={vi.fn()} onLeave={vi.fn()} onRename={vi.fn()} />
  const { rerender } = render(table(view))
  return { user: userEvent.setup(), update: (next: PlayerView['players']) => rerender(table({ ...view, players: next })) }
}
const withRings = [
  { ...ana, rings: [{ kind: 'fuego' as const }, { kind: 'sombras' as const }] },
  { ...bob, rings: [{ kind: 'trucos' as const }, { kind: 'energia' as const }] },
]

it('shows the rings of a player large, both at once', async () => {
  const { user } = setup(withRings)
  await user.click(screen.getByRole('button', { name: 'Anillos de Bob: Anillo de los Trucos y Anillo de Energía' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Anillos de Bob' }))
  expect(dialog.getByRole('img', { name: 'Anillo de los Trucos' })).toHaveAttribute('src', '/rings/trucos.webp')
  expect(dialog.getByRole('img', { name: 'Anillo de Energía' })).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: 'Cerrar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('shows mine too', async () => {
  const { user } = setup(withRings)
  await user.click(screen.getByRole('button', { name: /^Mis anillos: Anillo de Fuego/ }))
  expect(screen.getByRole('dialog', { name: 'Mis anillos' })).toBeInTheDocument()
})

it('closes if the rings go away, and stays closed when there are new ones', async () => {
  const { user, update } = setup(withRings)
  await user.click(screen.getByRole('button', { name: /^Anillos de Bob/ }))
  update([ana, bob])
  expect(screen.queryByRole('dialog')).toBeNull()
  update(withRings)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('says nothing about rings where there are none', () => {
  setup([ana, bob])
  expect(screen.queryByRole('button', { name: /anillos/i })).toBeNull()
})
