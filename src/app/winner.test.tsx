import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const base: PlayerView = {
  me: 'ana',
  version: 1,
  gameNumber: 1,
  players: [
    { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0, barrierCount: 0, tokens: { orb: 0, gem: 3 } },
    { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0, barrierCount: 2 },
  ],
  hand: [],
  deckCount: 30,
  discard: [],
  table: [],
}
const won = (id: string, name: string, gameNumber = 1) => ({ ...base, gameNumber, winner: { id, name } })

function setup(view: PlayerView) {
  const send = vi.fn()
  const page = (v: PlayerView) => <GameTable view={v} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
  const { rerender } = render(page(view))
  return { send, user: userEvent.setup(), update: (v: PlayerView) => rerender(page(v)) }
}
const dialog = () => screen.queryByRole('dialog')
afterEach(() => vi.restoreAllMocks())

describe('"Tomar cerveza"', () => {
  it.each([true, false])('asks first, because it ends the game for everybody (answer: %s)', async (answer) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(answer)
    const { send, user } = setup(base)
    await user.click(screen.getByRole('button', { name: /^Mis orbes y gemas/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Tomar cerveza (3 gemas)' }))
    expect(confirm).toHaveBeenCalledOnce()
    expect(send.mock.calls).toEqual(answer ? [[{ type: 'drinkBeer' }]] : [])
  })
})

describe('when somebody wins', () => {
  it.each([
    ['ana', 'Ana', '¡Ganaste la cerveza!'],
    ['bob', 'Bob', '¡Bob ganó la cerveza!'],
  ])('says who (%s)', (id, name, title) => {
    setup(won(id, name))
    expect(dialog()).toHaveAccessibleName(title)
  })

  it('can be closed to look at the table, whose corner still says it', async () => {
    const { user, update, send } = setup(won('bob', 'Bob'))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(dialog()).toBeNull()
    expect(screen.getByText('¡Ganó la cerveza!').closest('.corner')).toHaveTextContent('Bob')
    update({ ...won('bob', 'Bob'), version: 2 })
    expect(dialog()).toBeNull()
    expect(send).not.toHaveBeenCalled()

    update(won('bob', 'Bob', 2)) // they win the next game too
    expect(dialog()).toBeInTheDocument()
  })

  it('"Jugar otra vez" starts another game, and the dialog goes away for everybody', async () => {
    const { user, update, send } = setup(won('bob', 'Bob'))
    await user.click(screen.getByRole('button', { name: 'Jugar otra vez' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'start' })
    update({ ...base, gameNumber: 2 })
    expect(dialog()).toBeNull()
  })

  it('"Iniciar partida" does not ask, since the game is over', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { user, send } = setup(won('bob', 'Bob'))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    await user.click(screen.getByRole('menuitem', { name: 'Iniciar partida' }))
    expect(confirm).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledWith({ type: 'start' })
  })
})
