import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const player = (id: string, name: string, seat: number) => ({ id, name, seat, connected: true, handCount: 0 })
const [ana, bob, eva] = [player('ana', 'Ana', 0), player('bob', 'Bob', 1), player('eva', 'Eva', 2)]
const base: PlayerView = {
  me: 'ana',
  version: 1,
  players: [ana, bob, eva],
  hand: [],
  deckCount: 40,
  discard: [],
  table: [],
}

function setup(over: Partial<PlayerView> = {}) {
  const send = vi.fn()
  const page = (view: PlayerView) => <GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
  const { rerender } = render(page({ ...base, ...over }))
  return { send, user: userEvent.setup(), update: (v: Partial<PlayerView>) => rerender(page({ ...base, ...v })) }
}

describe('starting a game', () => {
  async function open(over?: Partial<PlayerView>) {
    const { send, user, update } = setup(over)
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    await user.click(screen.getByRole('menuitem', { name: 'Iniciar partida' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Iniciar partida' }))
    const start = () => user.click(dialog.getByRole('button', { name: 'Iniciar' }))
    return { send, user, update, dialog, start }
  }

  it('by default somebody at random starts, and it goes clockwise', async () => {
    const { send, start } = await open()
    expect(send).not.toHaveBeenCalled()
    await start()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'start', clockwise: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('lets me choose who starts and the direction', async () => {
    const { send, user, dialog, start } = await open()
    await user.click(dialog.getByRole('radio', { name: 'Bob' }))
    await user.click(dialog.getByRole('radio', { name: 'Antihorario' }))
    await start()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'start', first: 'bob', clockwise: false })
  })

  it('offers only who is here, and the direction only if it matters', async () => {
    const { dialog } = await open({ players: [ana, bob, { ...eva, connected: false }] })
    expect(dialog.queryByRole('radio', { name: 'Eva' })).toBeNull()
    expect(dialog.queryByRole('radio', { name: 'Horario' })).toBeNull()
  })

  it('starts with nobody I did not choose, if they leave meanwhile', async () => {
    const { send, user, update, dialog, start } = await open()
    await user.click(dialog.getByRole('radio', { name: 'Bob' }))
    update({ players: [ana, eva] })
    expect(dialog.getByRole('radio', { name: 'Al azar' })).toBeChecked()
    await start()
    expect(send).toHaveBeenCalledWith({ type: 'start', clockwise: true })
  })

  it('"Cancelar" does nothing', async () => {
    const { send, user, dialog } = await open()
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(send).not.toHaveBeenCalled()
  })
})

describe('"Asignar turno"', () => {
  async function open(over?: Partial<PlayerView>) {
    const { send, user } = setup(over)
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    await user.click(screen.getByRole('menuitem', { name: 'Asignar turno' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Asignar turno' }))
    const assign = () => user.click(dialog.getByRole('button', { name: 'Asignar' }))
    return { send, user, dialog, assign }
  }

  it('in a game started by hand, somebody at random and clockwise by default', async () => {
    const { send, dialog, assign } = await open({ players: [{ ...ana, handCount: 3 }, bob, eva] })
    expect(dialog.queryByText(/se pierde/)).toBeNull() // it touches no cards
    await assign()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'setTurn', clockwise: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens with the current turn, so I change only what I want', async () => {
    const { send, user, dialog, assign } = await open({ turn: { player: 'bob', clockwise: false } })
    expect(dialog.getByRole('radio', { name: 'Bob' })).toBeChecked()
    expect(dialog.getByRole('radio', { name: 'Antihorario' })).toBeChecked()
    await user.click(dialog.getByRole('radio', { name: 'Eva' }))
    await assign()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'setTurn', player: 'eva', clockwise: false })
  })

  it('is disabled when the game is over', async () => {
    const { user } = setup({ winner: { id: 'bob', name: 'Bob' } })
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    expect(screen.getByRole('menuitem', { name: 'Asignar turno' })).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('whose turn it is', () => {
  const turnOf = (id: string) => ({ turn: { player: id, clockwise: true } })
  const pass = () => screen.getByRole('button', { name: 'Paso' })

  it('says it next to the name, in the corner and in the row of players', () => {
    setup(turnOf('bob'))
    const icons = screen.getAllByRole('img', { name: 'Es su turno' })
    expect(icons).toHaveLength(2)
    expect(icons[0].closest('li')).toHaveTextContent('Bob')
    expect(icons[1].closest('.corner')).toHaveTextContent('Bob')
    expect(screen.getByRole('group', { name: 'Zona de Bob' })).toHaveClass('current')
    expect(screen.getByRole('group', { name: 'Zona de Ana (yo)' })).not.toHaveClass('current')
  })

  it('"Paso" ends my turn', async () => {
    const { send, user } = setup(turnOf('ana'))
    await user.click(pass())
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'pass', player: 'ana' })
  })

  it.each<[string, Partial<PlayerView>]>([
    ['it is not my turn', turnOf('bob')],
    ['there is no game', {}],
  ])('"Paso" is disabled when %s', (_, over) => {
    setup(over)
    expect(pass()).toBeDisabled()
  })

  it('anyone can pass for a player who is away', async () => {
    const { send, user } = setup({ ...turnOf('bob'), players: [ana, { ...bob, connected: false }, eva] })
    await user.click(pass())
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'pass', player: 'bob' })
  })
})
