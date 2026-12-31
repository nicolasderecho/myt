/**
 * Card catalog. Quantities come from the reference sheet `cartas/cartas MyT V3.jpg`.
 * A "kind" is a card design (e.g. fuego); the deck holds several copies of some kinds.
 */
export const DECK_COMPOSITION = {
  destruir: 2,
  atacar: 2,
  asaltar: 1,
  apurarse: 2,
  interrupcion: 2,
  intuicion: 1,
  energia: 4,
  plagio: 4,
  flash: 2,
  libros: 2,
  gema: 2,
  hielo: 1,
  generador: 1,
  escudo: 1,
  bomba: 1,
  agujero_negro: 1,
  espia: 1,
  fuego: 4,
  circulo_proteccion: 3,
  anulador: 3,
} as const

export type CardKind = keyof typeof DECK_COMPOSITION

export const CARD_KINDS = Object.keys(DECK_COMPOSITION) as CardKind[]

/** Human-readable names, as printed on the cards. */
export const CARD_LABELS: Record<CardKind, string> = {
  destruir: 'Destruir',
  atacar: 'Atacar',
  asaltar: 'Asaltar',
  apurarse: 'Apurarse',
  interrupcion: 'Interrupción',
  intuicion: 'Intuición',
  energia: 'Energía',
  plagio: 'Plagio',
  flash: 'Flash',
  libros: 'Libros',
  gema: 'Gema',
  hielo: 'Hielo',
  generador: 'Generador',
  escudo: 'Escudo',
  bomba: 'Bomba',
  agujero_negro: 'Agujero Negro',
  espia: 'Espía',
  fuego: 'Fuego',
  circulo_proteccion: 'Círculo de Protección',
  anulador: 'Anulador',
}

/** The objects (blue cards), and how many red gems each has printed: its life. */
export const PRINTED_LIFE_GEMS: Partial<Record<CardKind, number>> = {
  generador: 1,
  escudo: 1,
  bomba: 1,
  agujero_negro: 1,
  libros: 0,
  gema: 0,
  hielo: 0,
  fuego: 0,
  circulo_proteccion: 0,
  anulador: 0,
}

export const isObject = (kind: CardKind) => kind in PRINTED_LIFE_GEMS

/** `lifeGems` is absent on a card until someone changes it, so then it's what is printed. */
export const lifeGemsOf = (kind: CardKind, card: { lifeGems?: number }): number =>
  card.lifeGems ?? PRINTED_LIFE_GEMS[kind] ?? 0

interface CounterConfig {
  /** A file of public/tokens/, without the extension. An hourglass if absent. */
  icon?: string
}

/** The cards that make players count something, always up from zero. Bomba: the turns since it was played. */
export const CARD_COUNTERS: Partial<Record<CardKind, CounterConfig>> = {
  bomba: {},
}

export const counterImage = ({ icon = 'hourglass' }: CounterConfig) => `/tokens/${icon}.svg`

/** One entry per physical card (40 total), in catalog order. */
export function buildDeckKinds(): CardKind[] {
  return CARD_KINDS.flatMap((kind) => Array<CardKind>(DECK_COMPOSITION[kind]).fill(kind))
}

/**
 * Image URL for a card face, or the card back when `kind` is null (hidden).
 * 'large' (800 px) is for the zoom preview; 'normal' (400 px) for everything else.
 */
export function cardImage(kind: CardKind | null | undefined, size: 'normal' | 'large' = 'normal'): string {
  return `/cards/${size === 'large' ? 'large/' : ''}${kind ?? 'back'}.webp`
}
