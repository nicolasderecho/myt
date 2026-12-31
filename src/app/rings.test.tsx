import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const ana = { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0 }
const bob = { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0 }

function setup(players: PlayerView['players'], game: PlayerView['game'] = 'expansion') {
  const send = vi.fn()
  const view: PlayerView = { me: 'ana', version: 1, game, players, hand: [], deckCount: 50, discard: [], table: [] }
  const table = (v: PlayerView) => <GameTable view={v} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
  const { rerender } = render(table(view))
  return { send, user: userEvent.setup(), update: (next: PlayerView['players']) => rerender(table({ ...view, players: next })) }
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

it('says nothing about rings in the base game', () => {
  setup([ana, bob], 'base')
  expect(screen.queryByRole('button', { name: /anillo/i })).toBeNull()
})

const mine = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /^Mis anillos/ }))
  const [first, second] = within(screen.getByRole('dialog')).getAllByRole('listitem')
  return [within(first), within(second)]
}
const usedAna = { ...ana, rings: [{ kind: 'negacion' as const, used: true }, { kind: 'fuego' as const }] }

it('uses the power of a ring that has one', async () => {
  const { send, user } = setup([{ ...ana, rings: [{ kind: 'negacion' }, { kind: 'fuego' }] }, bob])
  const [negacion, fuego] = await mine(user)
  expect(fuego.queryByRole('button', { name: 'Usar poder' })).toBeNull()
  await user.click(negacion.getByRole('button', { name: 'Usar poder' }))
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'markRing', ring: 'negacion', used: true })
})

it('says that a power was used, and lets me correct it', async () => {
  const { send, user } = setup([usedAna, bob])
  expect(screen.getByRole('button', { name: /Anillo de Negación \(poder usado\) y Anillo de Fuego$/ })).toBeInTheDocument()
  const [negacion] = await mine(user)
  expect(negacion.getByText('Poder usado')).toBeInTheDocument()
  await user.click(negacion.getByRole('button', { name: 'Marcar como no usado' }))
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'markRing', ring: 'negacion', used: false })
})

it.each([
  ['Cambiar por otro', 'Cambiar', 'swapRing'],
  ['Descartar', 'Descartar', 'discardRing'],
])('"%s" asks first', async (button, confirm, type) => {
  const { send, user } = setup([usedAna, bob])
  const [, fuego] = await mine(user)
  await user.click(fuego.getByRole('button', { name: button }))
  expect(send).not.toHaveBeenCalled()
  const question = screen.getByRole('alertdialog')
  expect(question).toHaveTextContent('Anillo de Fuego')
  await user.click(within(question).getByRole('button', { name: confirm }))
  expect(send).toHaveBeenCalledExactlyOnceWith({ type, ring: 'fuego' })
})

it('the rings of others can only be read', async () => {
  const { user } = setup(withRings)
  await user.click(screen.getByRole('button', { name: /^Anillos de Bob/ }))
  expect(within(screen.getByRole('dialog')).getAllByRole('button')).toHaveLength(1) // ✕
})

it.each([
  [[], true],
  [[{ kind: 'fuego' as const }], true],
  [[{ kind: 'fuego' as const }, { kind: 'sombras' as const }], false],
])('an empty place takes a random ring, only for me (%#)', async (rings, hasPlace) => {
  const { send, user } = setup([{ ...ana, rings }, bob])
  const places = screen.queryAllByRole('button', { name: 'Tomar un anillo al azar' })
  expect(places).toHaveLength(hasPlace ? 1 : 0)
  if (!hasPlace) return
  await user.click(places[0])
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'takeRing' })
})
