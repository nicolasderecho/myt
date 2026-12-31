import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { counterImage } from '../shared/cards'
import type { PlayerView, TableCardView } from '../shared/view'
import { GameTable } from './GameTable'

function setup(card: Partial<TableCardView>) {
  const send = vi.fn()
  const view: PlayerView = {
    me: 'ana',
    version: 1,
    players: [{ id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0 }],
    hand: [],
    deckCount: 39,
    discard: [],
    table: [{ id: 'x', x: 0.5, y: 0.5, rotation: 0, faceUp: true, ...card }],
  }
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  const user = userEvent.setup()
  const element = within(screen.getByRole('region', { name: 'Mesa' })).getByRole('button')
  const select = async () => {
    await user.click(element)
    return within(screen.getByRole('toolbar'))
  }
  return { send, user, element, select }
}

describe('counter of a card', () => {
  it.each([
    [undefined, '0'],
    [2, '2'],
  ])('is shown and described on the card: %s', (counter, text) => {
    const { element } = setup({ kind: 'bomba', counter })
    expect(within(element).getByText(text)).toBeInTheDocument()
    expect(element).toHaveAttribute('aria-description', `1 gema roja, contador: ${text}`)
  })

  it('goes up and down from the action bar, which stays open', async () => {
    const { send, user, select } = setup({ kind: 'bomba', counter: 1 })
    const bar = await select()
    await user.click(bar.getByRole('button', { name: 'Sumar al contador' }))
    await user.click(bar.getByRole('button', { name: 'Restar del contador' }))
    expect(send.mock.calls).toEqual([
      [{ type: 'changeCounter', cardId: 'x', by: 1 }],
      [{ type: 'changeCounter', cardId: 'x', by: -1 }],
    ])
  })

  it('cannot go below zero', async () => {
    const bar = await setup({ kind: 'bomba' }).select()
    expect(bar.getByRole('button', { name: 'Restar del contador' })).toBeDisabled()
  })

  it.each<Partial<TableCardView>>([{ kind: 'generador' }, { faceUp: false }])('is not offered for %j', async (card) => {
    const bar = await setup(card).select()
    expect(bar.queryByRole('button', { name: /contador/ })).toBeNull()
  })

  it('has an hourglass, unless the card says otherwise', () => {
    expect(counterImage({})).toBe('/tokens/hourglass.svg')
    expect(counterImage({ icon: 'orb' })).toBe('/tokens/orb.svg')
  })
})
