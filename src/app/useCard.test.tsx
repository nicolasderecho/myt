import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CARD_LABELS, type CardKind } from '../shared/cards'
import type { LastMove } from '../shared/game'
import type { PlayerView, TableCardView } from '../shared/view'
import { GameTable } from './GameTable'

const player = (name: string, seat: number) => ({ id: name.toLowerCase(), name, seat, connected: true, handCount: 0 })
const base: PlayerView = {
  me: 'ana', version: 1, players: [player('Ana', 0), player('Bob', 1)], hand: [], deckCount: 39, discard: [], table: [],
}
const table = (view: Partial<PlayerView>, send = vi.fn()) => (
  <GameTable view={{ ...base, ...view }} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
)
const onTable = (kind?: CardKind): TableCardView[] => [{ id: 'x', x: 0.5, y: 0.5, rotation: 0, faceUp: !!kind, kind }]

afterEach(() => vi.useRealTimers())

describe('the button', () => {
  async function select(view: Partial<PlayerView>, name: string) {
    const send = vi.fn()
    render(table(view, send))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name }))
    return { send, user, bar: within(screen.getByRole('toolbar', { name: /^Acciones/ })) }
  }

  it.each<[string, Partial<PlayerView>, string, string]>([
    ['an object of the table', { table: onTable('fuego') }, 'Fuego', 'Consumir'],
    ['a Bomba of the table', { table: onTable('bomba') }, 'Bomba', 'Explotar'],
    ['a spell of the table', { table: onTable('atacar') }, 'Atacar', 'Usar'],
    ['a spell of my hand', { hand: [{ id: 'x', kind: 'atacar' }] }, 'Atacar', 'Usar'],
  ])('%s', async (_, view, card, label) => {
    const { send, user, bar } = await select(view, card)
    expect(bar.getByRole('button', { name: 'Descartar' })).toBeInTheDocument()
    await user.click(bar.getByRole('button', { name: label }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'use', cardId: 'x' })
    expect(screen.queryByRole('toolbar', { name: /^Acciones/ })).toBeNull()
  })

  it.each<[string, Partial<PlayerView>, string]>([
    ['an object of my hand', { hand: [{ id: 'x', kind: 'fuego' }] }, 'Fuego'],
    ['a face-down card', { table: onTable() }, 'Carta boca abajo'],
    ['Bomba in my hand', { hand: [{ id: 'x', kind: 'bomba' }] }, 'Bomba'],
    ['Piedra de la Torre', { table: onTable('piedra_torre') }, CARD_LABELS.piedra_torre],
  ])('is not there for %s', async (_, view, card) => {
    const { bar } = await select(view, card)
    expect(bar.queryByRole('button', { name: /Usar|Consumir|Explotar/ })).toBeNull()
  })
})

it('"Descartar" is also in ⋯, for phones, but only if the bar has "Usar", "Consumir" or "Explotar"', async () => {
  const send = vi.fn()
  render(table({ table: [...onTable('fuego'), { id: 'y', x: 0.2, y: 0.5, rotation: 0, faceUp: true, kind: 'piedra_torre' }] }, send))
  const user = userEvent.setup()
  const openMenu = async (card: string) => {
    await user.click(screen.getByRole('button', { name: card }))
    await user.click(screen.getByRole('button', { name: 'Más acciones' }))
  }
  await openMenu(CARD_LABELS.piedra_torre)
  expect(screen.queryByRole('menuitem', { name: 'Descartar' })).toBeNull()
  await user.keyboard('{Escape}')
  await openMenu('Fuego')
  await user.click(screen.getByRole('menuitem', { name: 'Descartar' }))
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'discard', cardId: 'x' })
})

it('a card that I turned face down in my hand has to be turned back first', async () => {
  render(table({ hand: [{ id: 'x', kind: 'atacar' }] }))
  const user = userEvent.setup()
  await user.dblClick(screen.getByRole('button', { name: 'Atacar' }))
  const card = screen.getByRole('button', { name: /boca abajo/ })
  if (!screen.queryByRole('toolbar', { name: /^Acciones/ })) await user.click(card)
  expect(screen.queryByRole('button', { name: 'Usar' })).toBeNull()
})

describe('the notice', () => {
  const move = (version: number, how: Exclude<LastMove['how'], 'undone'>, who = 'Bob', kind: CardKind = 'anulador'): Partial<PlayerView> => ({
    version,
    lastMove: { player: who.toLowerCase(), name: who, kind, how, version },
  })
  const notices = () => within(screen.getByRole('status', { name: 'Movimientos' })).queryAllByText(/./).map((n) => n.textContent)

  it.each([
    [move(2, 'consumed'), 'Bob consumió Anulador'],
    [move(2, 'used', 'Bob', 'atacar'), 'Bob usó Atacar'],
    [move(2, 'exploded', 'Bob', 'bomba'), 'Bob hizo explotar Bomba'],
    [move(2, 'exploded', 'Ana', 'bomba'), 'Hiciste explotar Bomba'],
    [move(2, 'discarded'), 'Bob descartó Anulador'],
    [move(2, 'consumed', 'Ana'), 'Consumiste Anulador'],
    [move(2, 'used', 'Ana', 'atacar'), 'Usaste Atacar'],
    [move(2, 'discarded', 'Ana'), 'Descartaste Anulador'],
  ])('%#: %s', (view, text) => {
    const { rerender } = render(table({}))
    expect(notices()).toEqual([])
    rerender(table(view))
    expect(notices()).toEqual([text])
  })

  it('is not shown for what happened before I came', () => {
    render(table(move(2, 'consumed')))
    expect(notices()).toEqual([])
  })

  it('two in a row are both shown, and each one goes away by itself', () => {
    vi.useFakeTimers()
    const { rerender } = render(table({}))
    rerender(table(move(2, 'used', 'Bob', 'flash')))
    act(() => vi.advanceTimersByTime(3000))
    rerender(table(move(3, 'consumed', 'Bob', 'gema')))
    expect(notices()).toEqual(['Bob usó Flash', 'Bob consumió Gema'])
    act(() => vi.advanceTimersByTime(2000))
    expect(notices()).toEqual(['Bob consumió Gema'])
    act(() => vi.advanceTimersByTime(3000))
    expect(notices()).toEqual([])
  })
})
