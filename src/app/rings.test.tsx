import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Ring } from '../shared/rings'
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

const counting = (counter?: number) => ({ rings: [{ kind: 'posibilidades' as const, counter }, { kind: 'fuego' as const }] })

it.each([
  [undefined, '0', false],
  [2, '2', false],
  [3, '3', true],
])('Posibilidades counts turns, and lights up when there is a card to draw: %s', (counter, text, ready) => {
  setup([ana, { ...bob, ...counting(counter) }])
  const button = screen.getByRole('button', { name: `Anillos de Bob: Anillo de Posibilidades (contador: ${text} de 3) y Anillo de Fuego` })
  expect(within(button).getByText(text)).toBeInTheDocument()
  expect(button.querySelector('.ready') !== null).toBe(ready)
})

it('I change my counter with + and −', async () => {
  const { send, user } = setup([{ ...ana, ...counting(1) }, bob])
  const [posibilidades, fuego] = await mine(user)
  expect(fuego.queryByRole('button', { name: 'Sumar al contador' })).toBeNull()
  await user.click(posibilidades.getByRole('button', { name: 'Sumar al contador' }))
  await user.click(posibilidades.getByRole('button', { name: 'Restar del contador' }))
  expect(send.mock.calls).toEqual([
    [{ type: 'changeRingCounter', ring: 'posibilidades', by: 1 }],
    [{ type: 'changeRingCounter', ring: 'posibilidades', by: -1 }],
  ])
})

it('I only read the counter of others', async () => {
  const { user } = setup([ana, { ...bob, ...counting(2) }])
  await user.click(screen.getByRole('button', { name: /^Anillos de Bob/ }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Contador: 2 de 3')).toBeInTheDocument()
  expect(dialog.queryByRole('button', { name: 'Sumar al contador' })).toBeNull()
})

const tricks = (ring: Partial<Ring> = {}) => ({ rings: [{ kind: 'trucos' as const, ...ring }, { kind: 'fuego' as const }] })
const bobs = { ...bob, rings: [{ kind: 'posibilidades' as const }, { kind: 'energia' as const }] }

describe('Trucos', () => {
  it('copies one of the rings of the others', async () => {
    const { send, user } = setup([{ ...ana, ...tricks() }, bobs])
    const [trucos, fuego] = await mine(user)
    expect(fuego.queryByRole('button', { name: 'Copiar un anillo' })).toBeNull()
    expect(trucos.queryByRole('button', { name: 'Sumar al contador' })).toBeNull()
    await user.click(trucos.getByRole('button', { name: 'Copiar un anillo' }))
    const dialog = within(screen.getByRole('dialog', { name: '¿Qué anillo copiar?' }))
    expect(dialog.getAllByRole('listitem').map((li) => within(li).getByRole('button').getAttribute('aria-label'))).toEqual([
      'Anillo de Posibilidades, de Bob',
      'Anillo de Energía, de Bob',
    ])
    await user.click(dialog.getByRole('button', { name: /^Anillo de Energía/ }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'copyRing', ring: 'energia' })
    expect(screen.getByRole('dialog', { name: 'Mis anillos' })).toBeInTheDocument()
  })

  it('can go back without choosing, and stop copying', async () => {
    const { send, user } = setup([{ ...ana, ...tricks({ copies: 'energia' }) }, bobs])
    const [trucos] = await mine(user)
    await user.click(trucos.getByRole('button', { name: 'Copiar otro anillo' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(send).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Copiar otro anillo' }))
    await user.click(screen.getByRole('button', { name: 'Ninguno' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'copyRing', ring: null })
  })

  it('cannot copy if nobody else has rings', async () => {
    const { user } = setup([{ ...ana, ...tricks() }, bob])
    const [trucos] = await mine(user)
    expect(trucos.getByRole('button', { name: 'Copiar un anillo' })).toBeDisabled()
  })

  it('everybody sees what it copies, and can read it', async () => {
    const { user } = setup([ana, { ...bob, ...tricks({ copies: 'energia' }) }])
    const button = screen.getByRole('button', {
      name: 'Anillos de Bob: Anillo de los Trucos (copia el Anillo de Energía) y Anillo de Fuego',
    })
    expect([...button.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(
      ['energia', 'trucos', 'fuego'].map((kind) => `/rings/icons/${kind}.webp`),
    )
    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'Copia el Anillo de Energía' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Anillo de Energía' }))
    expect(dialog.getByRole('img', { name: 'Anillo de Energía' })).toHaveAttribute('src', '/rings/energia.webp')
    await user.click(dialog.getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('dialog', { name: 'Anillos de Bob' })).toBeInTheDocument()
  })

  it('counts only while it copies Posibilidades', async () => {
    const { send, user } = setup([{ ...ana, ...tricks({ copies: 'posibilidades' }) }, bobs])
    expect(screen.getByRole('button', { name: /^Mis anillos/ })).toHaveAccessibleName(
      'Mis anillos: Anillo de los Trucos (copia el Anillo de Posibilidades, contador: 0 de 3) y Anillo de Fuego',
    )
    const [trucos] = await mine(user)
    await user.click(trucos.getByRole('button', { name: 'Sumar al contador' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'changeRingCounter', ring: 'trucos', by: 1 })
  })
})

it('F does not turn the card under the pointer while I read the rings', async () => {
  const send = vi.fn()
  const view: PlayerView = {
    me: 'ana', version: 1, game: 'expansion', players: withRings, hand: [], deckCount: 49, discard: [],
    table: [{ id: 'x', x: 0.5, y: 0.5, rotation: 0, faceUp: true, kind: 'fuego' }],
  }
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  const user = userEvent.setup()
  await user.hover(screen.getByRole('button', { name: 'Fuego' }))
  await user.keyboard('f')
  expect(send).toHaveBeenCalledOnce()
  screen.getByRole('button', { name: /^Anillos de Bob/ }).focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await user.keyboard('f')
  expect(send).toHaveBeenCalledOnce()
})
