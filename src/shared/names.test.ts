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

describe('randomPlayerName grammar', () => {
  it('agrees the adjective with the gender of the title (Bruja Helada, not Bruja Helado)', () => {
    const names = Array.from({ length: 300 }, (_, i) => randomPlayerName(createRng(i)))
    for (const name of names.filter((n) => n.startsWith('Bruja '))) {
      expect(name).not.toMatch(/o$/)
    }
    expect(names.some((n) => n.startsWith('Bruja '))).toBe(true)
  })
})
