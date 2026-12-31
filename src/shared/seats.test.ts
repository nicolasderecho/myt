import { describe, expect, it } from 'vitest'
import { areaOf, areaOnScreen, playPosition, seenFrom } from './seats'

type Point = { x: number; y: number }
const isInside = (seat: number, { x, y }: Point) => {
  const area = areaOf(seat)
  return x > area.x && x < area.x + 0.5 && y > area.y && y < area.y + 0.5
}
/** Plays n cards in a row from the same seat. */
function play(seat: number, n: number, table: Point[] = []) {
  const played: Point[] = []
  for (let i = 0; i < n; i++) played.push(playPosition(seat, [...table, ...played]))
  return played
}

describe('areas of the table', () => {
  it('gives each seat its own corner, the second one opposite the first', () => {
    expect([0, 1, 2, 3].map(areaOf)).toEqual([
      { x: 0, y: 0.5 },
      { x: 0, y: 0 },
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0 },
    ])
  })
})

describe('seenFrom', () => {
  const card = { x: 0.3, y: 0.9 }

  it('changes nothing for the seats at the bottom, and turns the table half way for those at the top', () => {
    for (const seat of [0, 2]) expect(seenFrom(seat, card)).toEqual(card)
    for (const seat of [1, 3]) expect(seenFrom(seat, card)).toEqual({ x: 1 - 0.3, y: 1 - 0.9 })
  })

  it('is its own opposite, so it also converts back', () => {
    for (const seat of [0, 1, 2, 3]) {
      const { x, y } = seenFrom(seat, seenFrom(seat, card))
      expect(x).toBeCloseTo(card.x)
      expect(y).toBeCloseTo(card.y)
    }
  })

  // A mirror would turn clockwise into counterclockwise for half of the players.
  it.each([0, 1, 2, 3])('goes around the seats in the same direction on every screen (seat %i)', (mySeat) => {
    const corners = [0, 1, 3, 2].map((seat) => areaOnScreen(mySeat, seat))
    // The area of the polygon: positive is clockwise, because y grows downwards.
    const area = corners.reduce((sum, p, i) => {
      const next = corners[(i + 1) % 4]
      return sum + p.x * next.y - next.x * p.y
    }, 0)
    expect(area).toBeGreaterThan(0)
  })

  it.each([0, 1, 2, 3])('puts the cards I play in the lower half of my screen (seat %i)', (seat) => {
    expect(seenFrom(seat, playPosition(seat, [])).y).toBeGreaterThan(0.5)
  })
})

describe('playPosition', () => {
  it.each([0, 1, 2, 3])('puts cards inside the area of seat %i, however many there are', (seat) => {
    expect(play(seat, 20).every((p) => isInside(seat, p))).toBe(true)
  })

  it('never puts a card exactly on another', () => {
    const played = play(0, 20).map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`)
    expect(new Set(played).size).toBe(20)
  })

  it('uses the first gap: skips a place with a card near, whoever put it there', () => {
    const [first, second] = play(0, 2)
    expect(playPosition(0, [{ x: first.x + 0.03, y: first.y - 0.03 }])).toEqual(second)
    expect(playPosition(0, [second])).toEqual(first)
  })

  it('does not depend on the cards in other areas', () => {
    expect(playPosition(0, play(1, 5))).toEqual(playPosition(0, []))
  })
})
