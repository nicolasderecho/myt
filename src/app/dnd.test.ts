import { describe, expect, it } from 'vitest'
import { dropAction, pointerToTablePosition } from './dnd'

const at = { x: 0.3, y: 0.6 }
const onTable = { onTable: true, at }
const elsewhere = { onTable: false, at }

describe('dropAction: what a drop means', () => {
  it('moves a table card, even if released past the edge (`at` is clamped)', () => {
    const move = { type: 'move', cardId: 'c1', ...at }
    expect(dropAction({ from: 'table', cardId: 'c1' }, onTable)).toEqual(move)
    expect(dropAction({ from: 'table', cardId: 'c1' }, elsewhere)).toEqual(move)
  })

  it('plays the top of the deck without naming the card', () => {
    expect(dropAction({ from: 'deck' }, onTable)).toEqual({ type: 'playFromDeck', ...at })
  })

  it('plays a discarded card face up', () => {
    const action = { type: 'play', cardId: 'c1', ...at, faceUp: true }
    expect(dropAction({ from: 'discard', cardId: 'c1' }, onTable)).toEqual(action)
  })

  it.each([true, false])('plays a hand card on the side it shows (face up: %s)', (faceUp) => {
    const action = { type: 'play', cardId: 'c1', ...at, faceUp }
    expect(dropAction({ from: 'hand', cardId: 'c1', faceUp }, onTable)).toEqual(action)
  })

  it('does nothing when a pile card is dropped off the table', () => {
    expect(dropAction({ from: 'deck' }, elsewhere)).toBeNull()
    expect(dropAction({ from: 'discard', cardId: 'c1' }, elsewhere)).toBeNull()
  })

  it('reorders the hand only if the card changed position', () => {
    const source = { from: 'hand', cardId: 'c1', faceUp: true } as const
    expect(dropAction(source, { ...elsewhere, hand: { from: 0, to: 2 } })).toEqual({
      type: 'moveInHand',
      cardId: 'c1',
      index: 2,
    })
    expect(dropAction(source, { ...elsewhere, hand: { from: 1, to: 1 } })).toBeNull()
  })

  it('playing on the table wins over positions crossed on the way', () => {
    const action = dropAction({ from: 'hand', cardId: 'c1', faceUp: true }, { ...onTable, hand: { from: 0, to: 2 } })
    expect(action).toMatchObject({ type: 'play' })
  })
})

describe('pointerToTablePosition', () => {
  const rect = { left: 100, top: 50, width: 400, height: 200 }

  it('converts screen pixels into normalized 0..1 table coordinates', () => {
    expect(pointerToTablePosition(300, 150, rect)).toEqual({ x: 0.5, y: 0.5 })
  })

  it('clamps positions outside the table', () => {
    expect(pointerToTablePosition(0, 999, rect)).toEqual({ x: 0, y: 1 })
  })
})
