import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const baseView: PlayerView = {
  me: 'ana',
  version: 1,
  players: [
    { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0 },
    { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0 },
  ],
  hand: [],
  deckCount: 37,
  discard: [],
  table: [],
}
const peek: PlayerView['peek'] = [
  { id: 'a', kind: 'fuego' },
  { id: 'b', kind: 'escudo' },
  { id: 'c', kind: 'bomba' },
]

function setup(over: Partial<PlayerView> = {}) {
  const send = vi.fn()
  render(<GameTable view={{ ...baseView, ...over }} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  const user = userEvent.setup()
  const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))
  const openCount = async () => {
    await user.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: /^mazo/i }) })
    await user.click(screen.getByRole('menuitem', { name: 'Ver las primeras…' }))
  }
  return { send, user, click, openCount }
}

describe('looking at the first cards of the deck', () => {
  it('asks how many, 3 by default', async () => {
    const { send, click, openCount } = setup()
    await openCount()
    expect(send).not.toHaveBeenCalled()
    await click('Ver')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'peekDeck', count: 3 })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never suggests more cards than the deck has', async () => {
    const { send, click, openCount } = setup({ deckCount: 2 })
    await openCount()
    await click('Ver')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'peekDeck', count: 2 })
  })

  it('shows the cards in draw order, followed by the rest of the deck', () => {
    setup({ peek })
    const dialog = screen.getByRole('dialog', { name: 'Primeras 3 cartas del mazo' })
    const items = within(dialog).getAllByRole('listitem')
    const names = items.map((li) => within(li).queryByRole('img')?.getAttribute('alt') ?? li.textContent)
    expect(names).toEqual(['Fuego', 'Escudo', 'Bomba', 'Resto del mazo (37)'])
  })

  it('returns them as arranged: C B - rest - A', async () => {
    const { send, click } = setup({ peek })
    await click(/^Fuego/)
    await click('Abajo del mazo')
    await click(/^Escudo/)
    await click('Mover a la derecha')
    await click('Listo')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'returnPeeked', top: ['c', 'b'], bottom: ['a'] })
  })

  it('moves a card past the rest of the deck with the arrows, and back', async () => {
    const { send, click } = setup({ peek })
    await click(/^Bomba/)
    await click('Mover a la derecha')
    expect(screen.getByRole('button', { name: 'Mover a la derecha' })).toBeDisabled()
    await click('Arriba del mazo')
    expect(screen.getByRole('button', { name: 'Mover a la izquierda' })).toBeDisabled()
    await click('Listo')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'returnPeeked', top: ['c', 'a', 'b'], bottom: [] })
  })

  it('leaves the deck as it was when cancelled', async () => {
    const { send, click } = setup({ peek })
    await click(/^Fuego/)
    await click('Abajo del mazo')
    await click('Cancelar')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'returnPeeked', top: ['a', 'b', 'c'], bottom: [] })
  })

  it.each([
    [1, 'mirando 1 carta del mazo'],
    [3, 'mirando 3 cartas del mazo'],
  ])('tells everyone who is looking at %i', (peekCount, text) => {
    setup({ players: [baseView.players[0], { ...baseView.players[1], peekCount }] })
    expect(within(within(screen.getByRole('banner')).getByText('Bob').closest('li')!).getByText(text)).toBeInTheDocument()
  })
})
