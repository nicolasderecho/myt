import { describe, expect, it } from 'vitest'
import { randomPlayerName } from './names'
import { createRng } from './rng'

describe('randomPlayerName', () => {
  it('builds a readable "<Title> <Adjective>" name', () => {
    expect(randomPlayerName(createRng(1))).toMatch(/^\p{L}+ \p{L}+$/u)
  })

  it('is deterministic given the rng and varies across seeds', () => {
    expect(randomPlayerName(createRng(1))).toBe(randomPlayerName(createRng(1)))
    const names = new Set(Array.from({ length: 20 }, (_, i) => randomPlayerName(createRng(i))))
    expect(names.size).toBeGreaterThan(5)
  })
})
