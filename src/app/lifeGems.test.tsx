import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView, TableCardView } from '../shared/view'
import { GameTable } from './GameTable'
import { LifeGems } from './LifeGems'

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
  const card_ = within(screen.getByRole('region', { name: 'Mesa' })).getByRole('button')
  const select = async () => {
    await user.click(card_)
    return within(screen.getByRole('toolbar'))
  }
  return { send, user, card: card_, select }
}

describe('red gems', () => {
  it.each<[string, Partial<TableCardView>, string | null]>([
    ['as printed', { kind: 'generador' }, '1 gema roja'],
    ['with one more', { kind: 'generador', lifeGems: 2 }, '2 gemas rojas'],
    ['added to an object without them', { kind: 'anulador', lifeGems: 1 }, '1 gema roja'],
    ['none left', { kind: 'generador', lifeGems: 0 }, 'Sin gemas rojas'],
    ['an object without them', { kind: 'anulador' }, null],
    ['not an object', { kind: 'energia' }, null],
    ['face down', { faceUp: false }, null],
  ])('are described on the card: %s', (_, card, description) => {
    const { card: element } = setup(card)
    if (description) expect(element).toHaveAttribute('aria-description', description)
    else expect(element).not.toHaveAttribute('aria-description')
  })

  it('are added and removed from the action bar, which stays open', async () => {
    const { send, user, select } = setup({ kind: 'generador' })
    const bar = await select()
    await user.click(bar.getByRole('button', { name: 'Agregar gema roja' }))
    await user.click(bar.getByRole('button', { name: 'Quitar gema roja' }))
    expect(send.mock.calls).toEqual([
      [{ type: 'changeLifeGems', cardId: 'x', by: 1 }],
      [{ type: 'changeLifeGems', cardId: 'x', by: -1 }],
    ])
  })

  it('cannot go below zero', async () => {
    const bar = await setup({ kind: 'anulador' }).select()
    expect(bar.getByRole('button', { name: 'Quitar gema roja' })).toBeDisabled()
  })

  it.each<Partial<TableCardView>>([{ kind: 'energia' }, { faceUp: false }])('are not offered for %j', async (card) => {
    const bar = await setup(card).select()
    expect(bar.queryByRole('button', { name: /gema roja/ })).toBeNull()
  })
})

it.each([
  ['cofre', false],
  ['piedra_torre', true],
  ['piedra_minera', true],
] as const)('covers the gems printed on the %s, on the right: %s', (kind, right) => {
  const { container } = render(<LifeGems card={{ id: 'x', x: 0, y: 0, rotation: 0, faceUp: true, kind }} />)
  expect(container.firstElementChild!.classList.contains('right')).toBe(right)
})
