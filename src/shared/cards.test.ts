import { describe, expect, it } from 'vitest'
import { CARD_KINDS, DECK_COMPOSITION, buildDeckKinds, cardImage } from './cards'

describe('deck composition (from cartas MyT V3.jpg)', () => {
  it('has 20 distinct card kinds', () => {
    expect(CARD_KINDS).toHaveLength(20)
  })

  it('builds a 40-card deck', () => {
    expect(buildDeckKinds()).toHaveLength(40)
  })

  it.each([
    ['energia', 4],
    ['plagio', 4],
    ['fuego', 4],
    ['circulo_proteccion', 3],
    ['anulador', 3],
    ['destruir', 2],
    ['bomba', 1],
  ] as const)('contains %s x%i', (kind, count) => {
    expect(DECK_COMPOSITION[kind]).toBe(count)
    expect(buildDeckKinds().filter((k) => k === kind)).toHaveLength(count)
  })
})

describe('cardImage', () => {
  it('maps a kind to its optimized image and the back to back.webp', () => {
    expect(cardImage('fuego')).toBe('/cards/fuego.webp')
    expect(cardImage(null)).toBe('/cards/back.webp')
  })

  it('has a large variant for zoomed previews', () => {
    expect(cardImage('fuego', 'large')).toBe('/cards/large/fuego.webp')
  })
})
