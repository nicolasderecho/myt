import { describe, expect, it } from 'vitest'
import { createRng, shuffle } from './rng'

describe('createRng', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng(42)
    const b = createRng(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })

  it('produces different sequences for different seeds', () => {
    expect(createRng(1)()).not.toEqual(createRng(2)())
  })

  it('returns numbers in [0, 1)', () => {
    const rng = createRng(7)
    for (let i = 0; i < 1000; i++) {
      const n = rng()
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(1)
    }
  })
})

describe('shuffle', () => {
  const items = Array.from({ length: 40 }, (_, i) => i)

  it('returns a permutation of the input (same elements)', () => {
    const result = shuffle(items, createRng(1))
    expect([...result].sort((a, b) => a - b)).toEqual(items)
  })

  it('does not mutate the input', () => {
    const copy = [...items]
    shuffle(items, createRng(1))
    expect(items).toEqual(copy)
  })

  it('is reproducible with the same seed and changes the order', () => {
    expect(shuffle(items, createRng(3))).toEqual(shuffle(items, createRng(3)))
    expect(shuffle(items, createRng(3))).not.toEqual(items)
  })
})
