import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { CARD_LABELS, DECKS, INSTANTS, PRINTED_LIFE_GEMS, cardKinds, isObject } from './cards'
import { RING_KINDS, RING_LABELS, hasPower } from './rings'

// What the expansion adds to the knowledge base. What is the same as in the base game isn't repeated there.
const KINDS = cardKinds('expansion')
const NEW_KINDS = KINDS.filter((kind) => !(kind in DECKS.base))

const cards = parseFiles(
  import.meta.glob<string>('../../knowledge/expansion/cartas/*.md', { query: '?raw', import: 'default', eager: true }),
)
const rings = parseFiles(
  import.meta.glob<string>('../../knowledge/expansion/anillos/*.md', { query: '?raw', import: 'default', eager: true }),
)
const [deck] = parseFiles(
  import.meta.glob<string>('../../knowledge/expansion/mazo_y_armado.md', { query: '?raw', import: 'default', eager: true }),
)

function parseFiles(files: Record<string, string>) {
  return Object.entries(files).map(([path, text]) => {
    const [, frontmatter, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? []
    return { fileId: path.split('/').pop()!.replace('.md', ''), meta: parse(frontmatter ?? '') as unknown, body: body ?? '' }
  })
}

const common = {
  id: z.enum(KINDS),
  type: z.literal('carta'),
  name: z.string(),
  nameEn: z.string(),
  copies: z.number().int().positive(),
  expansion: z.literal(true),
}
const cardSchema = z.discriminatedUnion('class', [
  z.strictObject({ ...common, class: z.literal('hechizo'), costs: z.strictObject({ jugar: z.literal(1) }) }),
  z.strictObject({ ...common, class: z.literal('instantaneo'), costs: z.strictObject({ jugar: z.literal(0) }) }),
  z.strictObject({
    ...common,
    class: z.literal('objeto'),
    costs: z.strictObject({ bajar: z.literal(1), consumir: z.union([z.literal(0), z.literal(1)]).optional() }),
    lifeGems: z.number().int().min(0),
  }),
])
const ringSchema = z.strictObject({
  id: z.enum(RING_KINDS),
  type: z.literal('anillo'),
  name: z.string(),
  nameEn: z.string(),
  ringPower: z.boolean(),
  expansion: z.literal(true),
})

describe('the cards of the expansion', () => {
  it('are the new ones, and Hielo, which does something else', () => {
    expect(cards.map((c) => c.fileId).toSorted()).toEqual([...NEW_KINDS, 'hielo'].toSorted())
  })

  it.each(cards)('$fileId matches the app', ({ fileId, meta, body }) => {
    const card = cardSchema.parse(meta)
    expect(card.id).toBe(fileId)
    expect(card.name).toBe(CARD_LABELS[card.id])
    expect(card.copies).toBe(DECKS.expansion[card.id])
    expect(card.class).toBe(isObject(card.id) ? 'objeto' : INSTANTS.has(card.id) ? 'instantaneo' : 'hechizo')
    if (card.class === 'objeto') expect(card.lifeGems).toBe(PRINTED_LIFE_GEMS[card.id])
    expect(body).toMatch(/## Texto de la carta\n\n> \S[\s\S]*## Traducción\n\n> \S/)
  })
})

describe('the rings', () => {
  it('are all there', () => expect(rings.map((r) => r.fileId).toSorted()).toEqual(RING_KINDS.toSorted()))

  it.each(rings)('$fileId matches the app', ({ fileId, meta, body }) => {
    const ring = ringSchema.parse(meta)
    expect(ring.id).toBe(fileId)
    expect(ring.name).toBe(RING_LABELS[ring.id])
    expect(ring.ringPower).toBe(hasPower(ring.id))
    expect(body).toMatch(/## Texto del anillo\n\n> \S[\s\S]*## Traducción\n\n> \S/)
    // Once in English and once in Spanish.
    expect(body.match(/^> \*\*Ring Power:\*\*/gm)?.length ?? 0).toBe(ring.ringPower ? 2 : 0)
  })
})

it('the deck has the same cards as in the app', () => {
  const schema = z.strictObject({
    id: z.literal('mazo_y_armado'),
    type: z.literal('regla'),
    name: z.string(),
    copies: z.record(z.enum(KINDS), z.number()),
    expansion: z.literal(true),
  })
  expect(schema.parse(deck.meta).copies).toEqual(DECKS.expansion)
})
