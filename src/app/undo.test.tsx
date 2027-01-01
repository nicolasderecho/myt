import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Undoable } from '../shared/undo'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const player = (name: string, seat: number) => ({ id: name.toLowerCase(), name, seat, connected: true, handCount: 0 })
const base: PlayerView = {
  me: 'ana', version: 1, players: [player('Ana', 0), player('Bob', 1)], hand: [], deckCount: 40, discard: [], table: [],
}
const table = (view: Partial<PlayerView>, send = vi.fn()) => (
  <GameTable view={{ ...base, ...view }} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
)

describe('"Deshacer"', () => {
  it.each<[Undoable, string]>([
    ['recycleDiscard', 'Barajar y mandar al mazo'],
    ['shuffle', 'Barajar'],
    ['addBarrier', 'Agregar barrera'],
    ['returnToDeck', 'Abajo del mazo'],
    ['drinkBeer', 'Tomar cerveza'],
  ])('%s: says what it undoes', async (canUndo, label) => {
    const send = vi.fn()
    render(table({ canUndo }, send))
    await userEvent.click(screen.getByRole('button', { name: `Deshacer «${label}»` }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'undo' })
  })

  it('is always there, but disabled if there is nothing to undo', () => {
    render(table({}))
    const button = screen.getByRole('button', { name: 'Deshacer' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', 'Nada para deshacer')
  })

  it('goes before ☰, which is always the last one', () => {
    render(table({ canUndo: 'shuffle' }))
    const undo = screen.getByRole('button', { name: /^Deshacer/ })
    expect(undo.nextElementSibling).toBe(screen.getByRole('button', { name: 'Menú' }))
  })

  it.each([
    ['bob', 'Bob deshizo «Barajar»'],
    ['ana', 'Deshiciste «Barajar»'],
  ])('everybody is told (%s)', (who, text) => {
    const { rerender } = render(table({}))
    const name = who === 'bob' ? 'Bob' : 'Ana'
    rerender(table({ version: 2, lastMove: { player: who, name, how: 'undone', action: 'shuffle', version: 2 } }))
    expect(within(screen.getByRole('status', { name: 'Movimientos' })).getByText(text)).toBeInTheDocument()
  })
})
