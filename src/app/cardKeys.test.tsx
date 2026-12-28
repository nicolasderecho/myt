import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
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
  render(<GameTable view={view} send={send} onLeave={vi.fn()} />)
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

  it('one press is one step, even if the key is held down', async () => {
    const { send, user } = setup()
    await user.hover(hidden())
    await user.keyboard('{r>5/}')
    expect(send).toHaveBeenCalledOnce()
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
