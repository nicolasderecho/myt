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
  deckCount: 2,
  discard: [
    { id: 'c7', kind: 'libros' },
    { id: 'c8', kind: 'bomba' },
  ],
  table: [],
}
const deckSearch: PlayerView['deckSearch'] = [
  { id: 'c1', kind: 'fuego' },
  { id: 'c2', kind: 'escudo' },
]

function setup(over: Partial<PlayerView> = {}) {
  const send = vi.fn()
  render(<GameTable view={{ ...baseView, ...over }} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  const user = userEvent.setup()
  const rightClick = (name: RegExp) =>
    user.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name }) })
  return { send, user, rightClick }
}
const menu = () => screen.queryByRole('menu')
const menuItems = () => screen.getAllByRole('menuitem').map((i) => i.textContent)
const dialog = () => screen.queryByRole('dialog')

describe('pile context menu', () => {
  it('right-clicking the deck opens a menu without drawing a card', async () => {
    const { send, rightClick } = setup()
    await rightClick(/^mazo/i)
    expect(menuItems()).toEqual(['Robar', 'Agregar barrera', 'Ver las primeras…', 'Buscar', 'Barajar'])
    expect(screen.getByRole('menuitem', { name: 'Robar' })).toHaveFocus()
    expect(send).not.toHaveBeenCalled()
  })

  it('also opens from the ⋯ button of the deck, for phones without right click', async () => {
    const { send, user } = setup()
    const more = screen.getByRole('button', { name: 'Opciones del mazo' })
    await user.click(more)
    expect(menuItems()).toEqual(['Robar', 'Agregar barrera', 'Ver las primeras…', 'Buscar', 'Barajar'])
    expect(send).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(more).toHaveFocus()
  })

  it('has no ⋯ button on empty piles', () => {
    setup({ deckCount: 0, discard: [] })
    expect(screen.queryByRole('button', { name: /^opciones del/i })).toBeNull()
  })

  it('closes with Escape, giving focus back to the pile', async () => {
    const { user, rightClick } = setup()
    await rightClick(/^mazo/i)
    await user.keyboard('{Escape}')
    expect(menu()).toBeNull()
    expect(screen.getByRole('button', { name: /^mazo/i })).toHaveFocus()
  })

  it('draws one card from the menu', async () => {
    const { send, user, rightClick } = setup()
    await rightClick(/^mazo/i)
    await user.click(screen.getByRole('menuitem', { name: 'Robar' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'draw', count: 1 })
    expect(menu()).toBeNull()
  })

  it('adds a barrier from the deck menu', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Opciones del mazo' }))
    await user.click(screen.getByRole('menuitem', { name: 'Agregar barrera' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'addBarrier' })
  })

  it('shuffles the deck from its menu', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Opciones del mazo' }))
    await user.click(screen.getByRole('menuitem', { name: 'Barajar' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'shuffle' })
    expect(menu()).toBeNull()
  })

  it('shuffles the discard pile into the deck, from its ⋯ button', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Opciones del descarte' }))
    expect(menuItems()).toEqual(['Buscar', 'Barajar y mandar al mazo'])
    await user.click(screen.getByRole('menuitem', { name: 'Barajar y mandar al mazo' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'recycleDiscard' })
    expect(menu()).toBeNull()
  })

  it('only offers to search an empty discard pile', async () => {
    const { rightClick } = setup({ discard: [] })
    await rightClick(/^descarte/i)
    expect(menuItems()).toEqual(['Buscar'])
  })

  it('moves between options with the arrow keys, wrapping around', async () => {
    const { send, user, rightClick } = setup()
    const item = (name: string) => screen.getByRole('menuitem', { name })
    await rightClick(/^mazo/i)
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(item('Buscar')).toHaveFocus()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(item('Robar')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(item('Barajar')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(item('Buscar')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'searchDeck', open: true })
  })
})

describe('searching the deck', () => {
  it('asks the server to reveal the deck (the client does not know its cards)', async () => {
    const { send, user, rightClick } = setup()
    await rightClick(/^mazo/i)
    await user.click(screen.getByRole('menuitem', { name: 'Buscar' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'searchDeck', open: true })
    expect(menu()).toBeNull()
    expect(dialog()).toBeNull()
  })

  it('shows every revealed card in a dialog', () => {
    setup({ deckSearch })
    const d = screen.getByRole('dialog', { name: 'Mazo (2)' })
    expect(within(d).getByAltText('Fuego')).toBeInTheDocument()
    expect(within(d).getByAltText('Escudo')).toBeInTheDocument()
  })

  it.each([
    ['A mi mano', { type: 'takeToHand', cardId: 'c2' }],
    ['Descartar', { type: 'discard', cardId: 'c2' }],
    ['Arriba del mazo', { type: 'returnToDeck', cardId: 'c2', position: 'top' }],
    ['Abajo del mazo', { type: 'returnToDeck', cardId: 'c2', position: 'bottom' }],
  ])('"%s" acts on the selected card', async (button, action) => {
    const { send, user } = setup({ deckSearch })
    await user.click(screen.getByAltText('Escudo'))
    await user.click(screen.getByRole('button', { name: button }))
    expect(send).toHaveBeenCalledExactlyOnceWith(action)
  })

  it('stays open after taking a card, to take more', async () => {
    const { user } = setup({ deckSearch })
    await user.click(screen.getByAltText('Escudo'))
    await user.click(screen.getByRole('button', { name: 'A mi mano' }))
    expect(dialog()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'A mi mano' })).toBeDisabled()
  })

  it('tells the server when I close the dialog', async () => {
    const { send, user } = setup({ deckSearch })
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'searchDeck', open: false })
  })

  it('shows who else is searching the deck', () => {
    setup({ players: [baseView.players[0], { ...baseView.players[1], searchingDeck: true }] })
    const seat = within(screen.getByRole('banner')).getByText('Bob').closest('li')!
    expect(within(seat).getByText(/buscando en el mazo/i)).toBeInTheDocument()
  })
})

describe('searching the discard pile', () => {
  it('opens from the menu with all its cards, and closes, without the server', async () => {
    const { send, user, rightClick } = setup()
    await rightClick(/^descarte/i)
    await user.click(screen.getByRole('menuitem', { name: 'Buscar' }))
    const d = screen.getByRole('dialog', { name: 'Descarte (2)' })
    expect(within(d).getByAltText('Libros')).toBeInTheDocument()
    expect(within(d).getByAltText('Bomba')).toBeInTheDocument()

    await user.click(within(d).getByRole('button', { name: 'Cerrar' }))
    expect(dialog()).toBeNull()
    expect(send).not.toHaveBeenCalled()
  })

  it('takes one card: the button waits for me to choose, and then the dialog closes', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: /^descarte/i }))
    const take = screen.getByRole('button', { name: 'A mi mano' })
    expect(take).toBeDisabled()
    await user.click(screen.getByAltText('Libros'))
    expect(take).toBeEnabled()
    await user.click(screen.getByAltText('Libros')) // again: not that one
    expect(take).toBeDisabled()

    await user.click(screen.getByAltText('Libros'))
    await user.click(take)
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'takeToHand', cardId: 'c7' })
    expect(dialog()).toBeNull()
  })

  it('offers no actions when there are no cards', async () => {
    const { user } = setup({ discard: [] })
    await user.click(screen.getByRole('button', { name: /^descarte/i }))
    expect(within(dialog()!).queryByRole('button', { name: 'A mi mano' })).toBeNull()
  })

  it('plays any discarded card on the table, face up', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: /^descarte/i }))
    await user.click(screen.getByAltText('Libros'))
    await user.click(screen.getByRole('button', { name: 'Jugar en la mesa' }))
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: 'play', cardId: 'c7', faceUp: true }),
    )
  })

  it('does not offer to discard a card that is already discarded', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /^descarte/i }))
    await user.click(screen.getByAltText('Libros'))
    expect(screen.getByRole('button', { name: 'A mi mano' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Descartar' })).toBeNull()
  })
})
