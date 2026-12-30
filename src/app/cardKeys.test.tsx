import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 30,
  discard: [{ id: 'c2', kind: 'gema' }],
  table: [
    { id: 'c8', x: 0.2, y: 0.5, faceUp: true, rotation: 0, kind: 'bomba' },
    { id: 'c9', x: 0.6, y: 0.5, faceUp: false, rotation: 0 },
  ],
}

function setup() {
  const send = vi.fn()
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  return { send, user: userEvent.setup() }
}
const bomba = () => screen.getByRole('button', { name: 'Bomba' })
const hidden = () => screen.getByRole('button', { name: 'Carta boca abajo' })

describe('F flips a table card', () => {
  it('flips the card under the pointer', async () => {
    const { send, user } = setup()
    await user.hover(hidden())
    await user.keyboard('f')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', cardId: 'c9' })
  })

  it('prefers the card under the pointer over the selected one', async () => {
    const { send, user } = setup()
    await user.click(bomba())
    await user.hover(hidden())
    await user.keyboard('F')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', cardId: 'c9' })
  })

  it('flips the selected card when the pointer is elsewhere', async () => {
    const { send, user } = setup()
    await user.click(bomba())
    await user.unhover(bomba())
    await user.keyboard('f')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', cardId: 'c8' })
  })

  it('flips the focused card (keyboard only)', async () => {
    const { send, user } = setup()
    bomba().focus()
    await user.keyboard('f')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', cardId: 'c8' })
  })

  it('works right after using a number field', async () => {
    const { send, user } = setup()
    await user.click(screen.getByLabelText('Cartas a robar'))
    await user.hover(hidden())
    await user.keyboard('f')
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', cardId: 'c9' })
  })

  it('does nothing without a card, with Ctrl (browser find), or behind a dialog', async () => {
    const { send, user } = setup()
    await user.keyboard('f')
    await user.hover(hidden())
    await user.keyboard('{Control>}f{/Control}')
    await user.click(screen.getByRole('button', { name: /^descarte/i }))
    bomba().focus()
    await user.keyboard('f')
    expect(send).not.toHaveBeenCalled()
  })
})

describe('E and R rotate a table card', () => {
  it.each([
    ['e', -15],
    ['r', 15],
    ['R', 15],
  ])('%s turns the card under the pointer by %i°', async (key, by) => {
    const { send, user } = setup()
    await user.hover(hidden())
    await user.keyboard(key)
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'rotate', cardId: 'c9', by })
  })

  it('does nothing over a card in my hand, or with Ctrl (browser reload)', async () => {
    const { send, user } = setup()
    await user.hover(screen.getByRole('button', { name: /fuego/i }))
    await user.keyboard('r')
    await user.hover(hidden())
    await user.keyboard('{Control>}r{/Control}')
    expect(send).not.toHaveBeenCalled()
  })
})

describe('holding a key down', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  // fireEvent, not user-event: these tests control when each repeat arrives.
  const press = (key: string) => fireEvent.keyDown(document.body, { key })
  /** What the browser does while a key is held: a repeated keydown every ~33 ms. */
  function hold(key: string, ms: number) {
    for (let t = 0; t < ms; t += 33) {
      vi.advanceTimersByTime(33)
      fireEvent.keyDown(document.body, { key, repeat: true })
    }
  }

  it('keeps rotating, but slower than the keyboard repeats', () => {
    const { send } = setup()
    fireEvent.pointerEnter(hidden())
    press('r')
    hold('r', 990) // 30 repeats
    expect(send.mock.calls.length).toBeGreaterThanOrEqual(7)
    expect(send.mock.calls.length).toBeLessThanOrEqual(11)
    expect(send).toHaveBeenLastCalledWith({ type: 'rotate', cardId: 'c9', by: 15 })
  })

  it('does not slow down separate quick presses', () => {
    const { send } = setup()
    fireEvent.pointerEnter(hidden())
    press('r')
    press('r')
    press('r')
    expect(send).toHaveBeenCalledTimes(3)
  })

  it('stays on the card it started on when the pointer moves to another', () => {
    const { send } = setup()
    fireEvent.pointerEnter(hidden())
    press('r')
    fireEvent.pointerLeave(hidden())
    fireEvent.pointerEnter(bomba())
    hold('r', 330)
    expect(send.mock.calls.length).toBeGreaterThan(1)
    expect(send.mock.calls.every(([action]) => action.cardId === 'c9')).toBe(true)
  })

  it('does not grab a card the pointer reaches with the key already down', () => {
    const { send } = setup()
    press('r')
    fireEvent.pointerEnter(hidden())
    hold('r', 330)
    expect(send).not.toHaveBeenCalled()
  })

  it('flips only once with F', () => {
    const { send } = setup()
    fireEvent.pointerEnter(hidden())
    press('f')
    hold('f', 990)
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'flip', cardId: 'c9' })
  })
})
