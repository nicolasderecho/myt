import { fireEvent, render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const base: PlayerView = {
  me: 'ana', version: 1, hand: [], deckCount: 40, discard: [], table: [],
  players: [{ id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0 }],
}
const table = (view: Partial<PlayerView>) => (
  <GameTable view={{ ...base, ...view }} send={vi.fn()} onLeave={vi.fn()} onRename={vi.fn()} />
)
/** jsdom doesn't know CSS animations, so React listens there to the event's old name. */
const endAnimation = (card: Element) => fireEvent(card, new Event('webkitAnimationEnd', { bubbles: true }))
// By class: it is only decoration, hidden from screen readers.
const animation = () => document.querySelector('.shuffle')

it('the deck moves when it is shuffled, and stops by itself', () => {
  const { rerender } = render(table({}))
  expect(animation()).toBeNull()
  rerender(table({ shuffles: 1 }))
  const first = animation()!
  expect(first).toHaveAttribute('aria-hidden', 'true')

  rerender(table({ shuffles: 2 })) // again, before it ends: it starts again
  expect(animation()).not.toBe(first)

  const cards = [...animation()!.children]
  endAnimation(cards[0])
  expect(animation()).not.toBeNull()
  endAnimation(cards.at(-1)!)
  expect(animation()).toBeNull()
})

it('not for a shuffle from before I came', () => {
  render(table({ shuffles: 3 }))
  expect(animation()).toBeNull()
})

it.each([0, 1])('not with %i cards, which have no order to change', (deckCount) => {
  const { rerender } = render(table({ deckCount }))
  rerender(table({ deckCount, shuffles: 1 }))
  expect(animation()).toBeNull()
})
