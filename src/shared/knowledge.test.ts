import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { CARD_LABELS, DECKS, INSTANTS, PRINTED_LIFE_GEMS, cardKinds } from './cards'

// The base game. The expansion is in knowledgeExpansion.test.ts.
const CARD_KINDS = cardKinds('base')

// `knowledge/` must not depend on the app (it may move to its own repo), so the
// check that both agree on the cards lives here, on the app side.
const cards = parseFiles(
  import.meta.glob<string>('../../knowledge/cartas/*.md', { query: '?raw', import: 'default', eager: true }),
)
const rules = parseFiles(
  import.meta.glob<string>('../../knowledge/reglas/*.md', { query: '?raw', import: 'default', eager: true }),
)

const faq = parseFiles(
  import.meta.glob<string>('../../knowledge/faq/*.md', { query: '?raw', import: 'default', eager: true }),
)

function parseFiles(files: Record<string, string>) {
  return Object.entries(files).map(([path, text]) => {
    const [, frontmatter, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? []
    return {
      fileId: path.split('/').pop()!.replace('.md', ''),
      meta: parse(frontmatter ?? '') as unknown,
      body: body ?? '',
    }
  })
}

const common = {
  id: z.enum(CARD_KINDS),
  type: z.literal('carta'),
  name: z.string(),
  copies: z.number().int().positive(),
  expansion: z.literal(false),
}
// Strict objects: a misspelled or misplaced field fails instead of being ignored.
const cardSchema = z.discriminatedUnion('class', [
  z.strictObject({ ...common, class: z.literal('hechizo'), costs: z.strictObject({ jugar: z.literal(1) }) }),
  z.strictObject({ ...common, class: z.literal('instantaneo'), costs: z.strictObject({ jugar: z.literal(0) }) }),
  z.strictObject({
    ...common,
    class: z.literal('objeto'),
    // Bomba has no `consumir`: it explodes by itself.
    costs: z.strictObject({ bajar: z.literal(1), consumir: z.union([z.literal(0), z.literal(1)]).optional() }),
    consumeAnytime: z.boolean(),
    lifeGem: z.boolean(),
  }),
])

const sourceSchema = z.discriminatedUnion('doc', [
  z.strictObject({ doc: z.literal('manual'), page: z.number().int().min(1).max(10) }),
  z.strictObject({ doc: z.literal('faq'), page: z.number().int().min(1).max(8) }),
])
const ruleSchema = z.strictObject({
  id: z.string(),
  type: z.enum(['regla', 'principio']),
  name: z.string(),
  cards: z.array(z.enum(CARD_KINDS)),
  sources: z.array(sourceSchema).min(1),
  expansion: z.literal(false),
})

const faqSchema = z.strictObject({
  id: z.string(),
  type: z.literal('faq'),
  cards: z.array(z.enum(CARD_KINDS)),
  rules: z.array(z.string()),
  settled: z.boolean(),
  sources: z.array(z.strictObject({ doc: z.literal('faq'), page: z.number().int().min(1).max(8) })).min(1),
  expansion: z.boolean(),
})

describe('knowledge base cards', () => {
  it('has exactly one file per card kind', () => {
    expect(cards.map((c) => c.fileId).sort()).toEqual([...CARD_KINDS].sort())
  })

  it.each(cards)('$fileId has valid metadata that matches the app', ({ fileId, meta }) => {
    const card = cardSchema.parse(meta)
    expect(card.id).toBe(fileId)
    expect(card.name).toBe(CARD_LABELS[card.id])
    expect(card.copies).toBe(DECKS.base[card.id])
  })

  it.each(cards)('$fileId quotes the text of the card', ({ body }) => {
    expect(body).toMatch(/## Texto de la carta\n\n> \S/)
  })
})

describe('knowledge base rules', () => {
  it('has both manual sections and general principles', () => {
    const types = new Set(rules.map((r) => ruleSchema.parse(r.meta).type))
    expect(types).toEqual(new Set(['regla', 'principio']))
  })

  it.each(rules)('$fileId has valid metadata and quotes its sources', ({ fileId, meta, body }) => {
    const rule = ruleSchema.parse(meta)
    expect(rule.id).toBe(fileId)
    expect(body).toMatch(/^> \S/m)
    // Every source listed is cited in the text, so the metadata can't go stale.
    for (const { doc, page } of rule.sources) {
      expect(body).toContain(`(${doc === 'faq' ? 'FAQ' : 'manual'}, p. ${page})`)
    }
  })
})

describe('knowledge base FAQ', () => {
  it('has the 41 questions of the FAQ', () => {
    expect(faq).toHaveLength(41)
  })

  it.each(faq)('$fileId has valid metadata, a question and an answer', ({ fileId, meta, body }) => {
    const entry = faqSchema.parse(meta)
    expect(entry.id).toBe(fileId)
    expect(body).toMatch(/^\n# .*\?/)
    expect(body).toMatch(/## Respuesta\n\n> \S/)
    const ruleIds = rules.map((r) => r.fileId)
    for (const rule of entry.rules) expect(ruleIds).toContain(rule)
  })
})

it('agrees with the app on which cards are objects, and which have a red gem', () => {
  const objects = cards
    .map((c) => cardSchema.parse(c.meta))
    .flatMap((c) => (c.class === 'objeto' ? [[c.id, c.lifeGem ? 1 : 0]] : []))
  const inBase = Object.entries(PRINTED_LIFE_GEMS).filter(([kind]) => kind in DECKS.base)
  expect(Object.fromEntries(objects)).toEqual(Object.fromEntries(inBase))
})

it('the app and the knowledge base agree on which cards are instants', () => {
  const instants = cards.map((c) => cardSchema.parse(c.meta)).filter((c) => c.class === 'instantaneo')
  expect(instants.map((c) => c.id).toSorted()).toEqual(CARD_KINDS.filter((kind) => INSTANTS.has(kind)).toSorted())
})
