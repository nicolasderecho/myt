import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [],
  hand: [
    { id: 'c1', kind: 'fuego' },
    { id: 'c2', kind: 'gema' },
  ],
  deckCount: 30,
  discard: [],
  table: [],
}

function setup() {
  const send = vi.fn()
  const ui = (v: PlayerView) => <GameTable view={v} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
  const { rerender } = render(ui(view))
  return { send, user: userEvent.setup(), show: (v: PlayerView) => rerender(ui(v)) }
}
const hand = () => screen.getByRole('region', { name: 'Mi mano' })
const cards = () => within(hand()).getAllByRole('img').map((i) => i.getAttribute('alt'))
const card = (name: string) => within(hand()).getByRole('button', { name })

describe('flipping a card in my hand', () => {
  it('turns with a double click, and back', async () => {
    const { user } = setup()
    await user.dblClick(card('Fuego'))
    expect(cards()).toEqual(['Carta boca abajo', 'Gema'])
    await user.dblClick(card('Carta boca abajo'))
    expect(cards()).toEqual(['Fuego', 'Gema'])
  })

  it('turns with F, for the card under the pointer', async () => {
    const { user } = setup()
    await user.hover(card('Gema'))
    await user.keyboard('f')
    expect(cards()).toEqual(['Fuego', 'Carta boca abajo'])
  })

  it('turns with the "Voltear" button (phones have no F key)', async () => {
    const { user } = setup()
    await user.click(card('Fuego'))
    await user.click(screen.getByRole('button', { name: 'Voltear' }))
    expect(cards()).toEqual(['Carta boca abajo', 'Gema'])
  })

  it('is private: the server is not told', async () => {
    const { send, user } = setup()
    await user.dblClick(card('Fuego'))
    expect(send).not.toHaveBeenCalled()
  })

  it('is forgotten when the card leaves my hand', async () => {
    const { user, show } = setup()
    await user.dblClick(card('Fuego'))
    show({ ...view, version: 2, hand: [view.hand[1]] })
    show({ ...view, version: 3 })
    expect(cards()).toEqual(['Fuego', 'Gema'])
  })
})
