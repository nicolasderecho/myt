import { describe, expect, it } from 'vitest'
import { CARD_COUNTERS, CARD_LABELS, DECKS, GAMES, PRINTED_LIFE_GEMS, buildDeckKinds, cardImage, cardKinds } from './cards'

describe('the deck of the base game (from cartas MyT V3.jpg)', () => {
  it('has 40 cards of 20 kinds', () => {
    expect(cardKinds('base')).toHaveLength(20)
    expect(buildDeckKinds('base')).toHaveLength(40)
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
    expect(DECKS.base[kind]).toBe(count)
    expect(buildDeckKinds('base').filter((k) => k === kind)).toHaveLength(count)
  })

  it('has no cards of the expansion', () => {
    expect(cardKinds('base')).not.toContain('cofre')
  })
})

describe('the deck of the expansion (from tabletop/expansion/mages.png)', () => {
  it('has 50 cards of 31 kinds', () => {
    expect(cardKinds('expansion')).toHaveLength(31)
    expect(buildDeckKinds('expansion')).toHaveLength(50)
  })

  it.each([
    ['cofre', 1],
    ['inteligencia', 2],
    ['sprint', 2],
    // In both games, but not as many.
    ['energia', 3],
    ['fuego', 3],
    ['flash', 1],
  ] as const)('contains %s x%i', (kind, count) => {
    expect(buildDeckKinds('expansion').filter((k) => k === kind)).toHaveLength(count)
  })

  it('knows the red gems printed on its objects', () => {
    expect(PRINTED_LIFE_GEMS).toMatchObject({
      cofre: 2,
      piedra_poder: 2,
      piedra_torre: 3,
      piedra_minera: 2,
      balanza: 0,
    })
  })

  it('counts orbs on the Cofre', () => {
    expect(CARD_COUNTERS.cofre).toEqual({ icon: 'orb' })
  })
})

describe('cardImage', () => {
  it('maps a kind to its optimized image and the back to back.webp', () => {
    expect(cardImage('fuego', 'base')).toBe('/cards/fuego.webp')
    expect(cardImage(null, 'base')).toBe('/cards/back.webp')
  })

  it('has a large variant for zoomed previews', () => {
    expect(cardImage('fuego', 'base', 'large')).toBe('/cards/large/fuego.webp')
  })

  it('has its own art in the expansion, with the same back', () => {
    expect(cardImage('fuego', 'expansion')).toBe('/cards/expansion/fuego.webp')
    expect(cardImage('fuego', 'expansion', 'large')).toBe('/cards/expansion/large/fuego.webp')
    expect(cardImage(null, 'expansion', 'large')).toBe('/cards/large/back.webp')
  })

  // Only the paths: without calling them, glob loads nothing.
  const files = Object.keys(import.meta.glob('../../public/cards/**/*.webp')).map((f) => f.replace('../../public', ''))
  it.each(GAMES)('has an image and a name for every card (%s)', (game) => {
    for (const kind of cardKinds(game)) {
      expect(files).toContain(cardImage(kind, game))
      expect(files).toContain(cardImage(kind, game, 'large'))
      expect(CARD_LABELS[kind]).toBeTruthy()
    }
  })
})
