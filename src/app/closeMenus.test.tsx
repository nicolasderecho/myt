import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [{ id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 1 }],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 2,
  discard: [],
  table: [{ id: 'c9', x: 0.5, y: 0.5, faceUp: true, rotation: 0, kind: 'bomba' }],
}

function setup() {
  const send = vi.fn()
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  return { send, user: userEvent.setup() }
}
const actions = () => screen.queryByRole('toolbar')
const card = (name: string) => screen.getByRole('button', { name })

describe('closing the actions of a selected card', () => {
  it.each(['Bomba', 'Fuego'])('✕ closes them and gives the focus back to the card (%s)', async (name) => {
    const { send, user } = setup()
    await user.click(card(name))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(actions()).toBeNull()
    expect(card(name)).toHaveFocus()
    expect(send).not.toHaveBeenCalled()
  })

  it('Escape closes them', async () => {
    const { user } = setup()
    await user.click(card('Bomba'))
    await user.keyboard('{Escape}')
    expect(actions()).toBeNull()
  })

  it.each([/mesa/i, /mi mano/i])('a click on the background closes them (%s)', async (region) => {
    const { user } = setup()
    await user.click(card('Bomba'))
    await user.click(screen.getByRole('region', { name: region }))
    expect(actions()).toBeNull()
  })

  it('a click on another card switches to it at once', async () => {
    const { user } = setup()
    await user.click(card('Bomba'))
    await user.click(card('Fuego'))
    expect(actions()).toHaveAccessibleName('Acciones: Fuego')
  })

  it('a click on the bar itself, between the buttons, does not close them', async () => {
    const { user } = setup()
    await user.click(card('Bomba'))
    await user.click(actions()!)
    expect(actions()).toBeInTheDocument()
  })

  it('opening the menu of a pile closes them', async () => {
    const { user } = setup()
    await user.click(card('Bomba'))
    await user.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: /^mazo/i }) })
    expect(actions()).toBeNull()
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })
})

// jsdom has no CloseWatcher, so the tests above use the Escape fallback. This stand-in
// plays the part of the browser: `requestClose()` is what Android's back button does.
describe('with CloseWatcher (back button on Android)', () => {
  const open = new Set<FakeCloseWatcher>()
  class FakeCloseWatcher {
    onclose: (() => void) | null = null
    constructor() {
      open.add(this)
    }
    destroy() {
      open.delete(this)
    }
    requestClose() {
      open.delete(this)
      this.onclose?.()
    }
  }
  const goBack = () => act(() => [...open].at(-1)!.requestClose())

  afterEach(() => {
    vi.unstubAllGlobals()
    open.clear()
  })

  it('back closes the actions of a card', async () => {
    vi.stubGlobal('CloseWatcher', FakeCloseWatcher)
    const { user } = setup()
    await user.click(card('Bomba'))
    goBack()
    expect(actions()).toBeNull()
  })

  it('back closes the menu of a pile', async () => {
    vi.stubGlobal('CloseWatcher', FakeCloseWatcher)
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Opciones del mazo' }))
    goBack()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('leaves no watcher behind when closed another way, or back would do nothing', async () => {
    vi.stubGlobal('CloseWatcher', FakeCloseWatcher)
    const { user } = setup()
    await user.click(card('Bomba'))
    await user.click(card('Fuego'))
    expect(open.size).toBe(1)
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(open.size).toBe(0)
  })
})

// jsdom doesn't load index.css, which shows ⋯ only on phones: here it is always there.
describe('the ⋯ menu of the action bar (phones)', () => {
  const openMore = async (name: string) => {
    const { send, user } = setup()
    await user.click(card(name))
    await user.click(screen.getByRole('button', { name: 'Más acciones' }))
    return { send, user }
  }

  it.each([
    ['Bomba', 'c9', 'Arriba del mazo', 'top'],
    ['Fuego', 'c1', 'Abajo del mazo', 'bottom'],
  ])('returns the card to the deck, and everything closes (%s)', async (name, cardId, item, position) => {
    const { send, user } = await openMore(name)
    await user.click(screen.getByRole('menuitem', { name: item }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'returnToDeck', cardId, position })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(actions()).toBeNull()
  })

  it('turns the card and stays open, to go on turning', async () => {
    const { send, user } = await openMore('Bomba')
    for (const name of ['Girar a la izquierda', 'Girar a la derecha', 'Girar']) {
      await user.click(screen.getByRole('menuitem', { name }))
    }
    expect(send.mock.calls.map(([action]) => action)).toEqual(
      [-15, 15, 90].map((by) => ({ type: 'rotate', cardId: 'c9', by })),
    )
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('does not offer to turn a card of the hand', async () => {
    await openMore('Fuego')
    expect(screen.queryByRole('menuitem', { name: /Girar/ })).toBeNull()
  })

  it.each(['click outside', 'Escape'])('%s goes back to the bar, with the card still selected', async (how) => {
    const { send, user } = await openMore('Bomba')
    if (how === 'Escape') await user.keyboard('{Escape}')
    else await user.click(document.querySelector('.pile-menu-backdrop')!)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(actions()).toHaveAccessibleName('Acciones: Bomba')
    expect(screen.getByRole('button', { name: 'Más acciones' })).toHaveFocus()
    expect(send).not.toHaveBeenCalled()
  })
})
