import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { areaOf } from '../shared/seats'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'bob',
  version: 1,
  players: [
    { id: 'ana', name: 'Ana', seat: 0, connected: false, handCount: 0 },
    { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 1 },
  ],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 2,
  discard: [{ id: 'c7', kind: 'libros' }],
  table: [],
}

function setup() {
  const send = vi.fn()
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  return { send, user: userEvent.setup() }
}
const inBobsArea = () => {
  const { x, y } = areaOf(1)
  return expect.objectContaining({
    type: 'play',
    x: expect.closeTo(x + 0.25, 0),
    y: expect.toSatisfy((n: number) => n > y && n < y + 0.5),
  })
}

describe('player areas', () => {
  it('shows an area with the name of each player, and none for empty seats', () => {
    setup()
    const areas = within(screen.getByRole('region', { name: 'Mesa' })).getAllByRole('group')
    expect(areas.map((a) => a.getAttribute('aria-label'))).toEqual(['Zona de Ana', 'Zona de Bob (yo)'])
  })

  it('uses the same color for the area and the name of a player', () => {
    setup()
    const names = within(screen.getByRole('banner')).getAllByRole('listitem')
    expect(names.map((li) => li.dataset.seat)).toEqual(['0', '1'])
    expect(screen.getByRole('group', { name: 'Zona de Ana' }).dataset.seat).toBe('0')
  })

  it('plays a card from my hand into my area', async () => {
    const { send, user } = setup()
    await user.click(screen.getByAltText('Fuego'))
    await user.click(screen.getByRole('button', { name: 'Jugar boca arriba' }))
    expect(send).toHaveBeenCalledWith(inBobsArea())
  })

  it('plays a card from the discard pile into my area', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: /^descarte/i }))
    await user.click(screen.getByAltText('Libros'))
    await user.click(screen.getByRole('button', { name: 'Jugar en la mesa' }))
    expect(send).toHaveBeenCalledWith(inBobsArea())
  })

  // Bob's seat is at the top of the table (see `view`).
  it('shows my own area at the bottom of my screen', () => {
    setup()
    expect(screen.getByRole('group', { name: 'Zona de Bob (yo)' })).toHaveStyle({ top: '50%' })
    expect(screen.getByRole('group', { name: 'Zona de Ana' })).toHaveStyle({ top: '0%' })
  })
})
