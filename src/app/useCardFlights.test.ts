import { describe, expect, it } from 'vitest'
import { flightMs } from './useCardFlights'

describe('flightMs', () => {
  const screen = 1000 // diagonal, in pixels

  it('takes longer the farther a card goes', () => {
    expect(flightMs(400, screen)).toBeGreaterThan(flightMs(350, screen))
  })

  it('is never too short to notice, nor longer than a flight across the screen', () => {
    expect(flightMs(0, screen)).toBe(200)
    expect(flightMs(500, screen)).toBe(330)
    expect(flightMs(1000, screen)).toBe(330)
  })

  it('looks the same on small and large screens', () => {
    expect(flightMs(400, screen)).toBe(flightMs(800, screen * 2))
  })
})
