import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameOverDialog, LOSER_MESSAGES, WINNER_MESSAGES } from './GameOverDialog'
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
    ['me', won('ana', 'Ana'), '¡Ganaste la cerveza!', 'beer', WINNER_MESSAGES],
    ['another player', won('bob', 'Bob'), '¡Perdiste!', 'defeat', LOSER_MESSAGES],
  ])('tells me how it went for me (the winner is %s)', (_, view, title, icon, messages) => {
    setup(view)
    expect(dialog()).toHaveAccessibleName(title)
    expect(dialog()!.querySelector('img')).toHaveAttribute('src', `/tokens/${icon}.svg`)
    expect(messages.filter((m) => dialog()!.textContent.includes(m))).toHaveLength(1)
  })

  it('tells the losers who won', () => {
    setup(won('bob', 'Bob'))
    expect(dialog()).toHaveTextContent('Bob se quedó con la cerveza.')
  })

  it('says nothing to who was not in that game: they did not lose', () => {
    const view = won('bob', 'Bob')
    setup({ ...view, players: view.players.map((p) => (p.id === 'ana' ? { ...p, barrierCount: undefined } : p)) })
    expect(dialog()).toBeNull()
    expect(screen.getByText('¡Ganó la cerveza!')).toBeInTheDocument()
  })

  it.each([0, 1, 2])('any of the messages can come up (%i), and it stays while the dialog is open', (i) => {
    const page = (rng: () => number) => <GameOverDialog winnerName="Bob" onClose={vi.fn()} rng={rng} />
    const { rerender } = render(page(() => (i + 0.5) / 3))
    expect(dialog()).toHaveTextContent(LOSER_MESSAGES[i])
    rerender(page(() => ((i + 1.5) % 3) / 3))
    expect(dialog()).toHaveTextContent(LOSER_MESSAGES[i])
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

  it('also works in a game started by hand, which has no number', async () => {
    const { user } = setup({ ...won('bob', 'Bob'), gameNumber: undefined })
    expect(dialog()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(dialog()).toBeNull()
  })

  it('goes away when somebody starts another game', () => {
    const { update } = setup(won('bob', 'Bob'))
    update({ ...base, gameNumber: 2 })
    expect(dialog()).toBeNull()
  })

  it('"Iniciar partida" does not warn, since the game is over', async () => {
    const { user } = setup(won('bob', 'Bob'))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    await user.click(screen.getByRole('menuitem', { name: 'Iniciar partida' }))
    expect(screen.getByRole('dialog', { name: 'Iniciar partida' })).not.toHaveTextContent('se pierde')
  })
})
