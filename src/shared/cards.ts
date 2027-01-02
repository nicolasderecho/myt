/**
 * Card catalog: which cards the deck of each game has, and how many copies.
 * A "kind" is a card design (e.g. fuego). Many are in both games: the card is the same, so
 * they share the id, and only its art and the number of copies change.
 */
export const DECKS = {
  /** From the reference sheet `cartas/cartas MyT V3.jpg`. */
  base: {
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
  },
  /** School of Mages, from `tabletop/expansion/mages.png`. */
  expansion: {
    plagio: 4,
    espia: 1,
    flash: 1,
    energia: 3,
    intuicion: 1,
    interrupcion: 2,
    inteligencia: 2,
    endurecimiento: 1,
    grieta: 1,
    sprint: 2,
    destruir: 2,
    extorsion: 1,
    atacar: 2,
    excavar: 1,
    apurarse: 2,
    asaltar: 1,
    cofre: 1,
    agujero_negro: 1,
    generador: 1,
    bomba: 1,
    escudo: 1,
    balanza: 1,
    libros: 2,
    hielo: 1,
    circulo_proteccion: 3,
    fuego: 3,
    anulador: 3,
    piedra_poder: 1,
    piedra_torre: 1,
    piedra_minera: 1,
    gema: 2,
  },
} as const

export type GameId = keyof typeof DECKS
export const GAMES = Object.keys(DECKS) as [GameId, ...GameId[]]

export type CardKind = { [G in GameId]: keyof (typeof DECKS)[G] }[GameId]

export const cardKinds = <G extends GameId>(game: G) => Object.keys(DECKS[game]) as (keyof (typeof DECKS)[G])[]

/** Human-readable names, as printed on the cards. Those of the expansion are ours: it is only in English. */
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
  inteligencia: 'Inteligencia',
  endurecimiento: 'Endurecimiento',
  grieta: 'Grieta',
  sprint: 'Sprint',
  extorsion: 'Extorsión',
  excavar: 'Excavar',
  cofre: 'Cofre',
  balanza: 'Balanza',
  piedra_poder: 'Piedra de Poder',
  piedra_torre: 'Piedra de la Torre',
  piedra_minera: 'Piedra Minera',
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
  cofre: 2,
  balanza: 0,
  piedra_poder: 2,
  piedra_torre: 3,
  piedra_minera: 2,
}

/** Printed on the right, not on the left. Ours have to cover them, or the card seems to have twice as many. */
export const GEMS_ON_THE_RIGHT: ReadonlySet<CardKind> = new Set<CardKind>(['piedra_torre', 'piedra_minera'])

export const isObject = (kind: CardKind) => kind in PRINTED_LIFE_GEMS

/**
 * What applying the effect of a card is called, or null if it can't be done from there. As in the rules,
 * objects are consumed, and only from the table. The others are used, usually straight from the hand.
 * `instant`: this card became one (Anillo de Energía), so an object doesn't have to be put on the table first.
 * Two objects have no "Consumir" effect: Bomba explodes after 2 turns, never from the hand, and Piedra de la Torre
 * only helps while it is there.
 */
export function howToUse(kind: CardKind, zone: 'hand' | 'table', instant = false): 'used' | 'consumed' | 'exploded' | null {
  if (!isObject(kind)) return 'used'
  if (kind === 'piedra_torre') return null
  if (kind === 'bomba') return zone === 'table' ? 'exploded' : null
  return zone === 'table' || instant ? 'consumed' : null
}

/** The yellow cards. They cost no action points. The rest are objects (blue) and spells (red). */
export const INSTANTS: ReadonlySet<CardKind> = new Set<CardKind>([
  'interrupcion',
  'intuicion',
  'energia',
  'plagio',
  'flash',
  'espia',
  'inteligencia',
  'endurecimiento',
  'grieta',
  'sprint',
])

/** With the Anillo de Energía. Not those that already are, nor the Bomba, which explodes only after 2 turns on the table. */
export const canBeInstant = (kind: CardKind) => kind !== 'bomba' && !INSTANTS.has(kind)

/** `lifeGems` is absent on a card until someone changes it, so then it's what is printed. */
export const lifeGemsOf = (kind: CardKind, card: { lifeGems?: number }): number =>
  card.lifeGems ?? PRINTED_LIFE_GEMS[kind] ?? 0

interface CounterConfig {
  /** A file of public/tokens/, without the extension. An hourglass if absent. */
  icon?: string
}

/** What some cards make players count, always up from zero. Bomba: the turns since it was played. Cofre: its orbs. */
export const CARD_COUNTERS: Partial<Record<CardKind, CounterConfig>> = {
  bomba: {},
  cofre: { icon: 'orb' },
}

export const counterImage = ({ icon = 'hourglass' }: CounterConfig) => `/tokens/${icon}.svg`

/** One entry per physical card, in catalog order. */
export function buildDeckKinds(game: GameId): CardKind[] {
  const copies: Partial<Record<CardKind, number>> = DECKS[game]
  const kinds: CardKind[] = cardKinds(game)
  return kinds.flatMap((kind) => Array<CardKind>(copies[kind] ?? 0).fill(kind))
}

/**
 * Image URL for a card face, or the card back when `kind` is null (hidden).
 * 'large' (800 px) is for the zoom preview; 'normal' (400 px) for everything else.
 * `game` is required: with a default, forgetting it would show the art of the wrong game.
 */
export function cardImage(
  kind: CardKind | null | undefined,
  game: GameId,
  size: 'normal' | 'large' = 'normal',
): string {
  // Both games have the same back.
  const folder = game === 'expansion' && kind ? 'expansion/' : ''
  return `/cards/${folder}${size === 'large' ? 'large/' : ''}${kind ?? 'back'}.webp`
}
