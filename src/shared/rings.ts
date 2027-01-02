/**
 * The rings of the expansion: powers of a player, not cards. They live in `Player`, because everybody
 * sees them. There is one of each, so the ones nobody has are simply the rest: no pile to keep in sync.
 */
import { shuffle, type Rng } from './rng'

/** The names are ours: the expansion is only in English. */
export const RING_LABELS = {
  negacion: 'Anillo de Negación',
  energia: 'Anillo de Energía',
  intuicion: 'Anillo de Intuición',
  posibilidades: 'Anillo de Posibilidades',
  proteccion: 'Anillo de Protección',
  resiliencia: 'Anillo de Resiliencia',
  fuego: 'Anillo de Fuego',
  sombras: 'Anillo de las Sombras',
  velocidad: 'Anillo de Velocidad',
  trucos: 'Anillo de los Trucos',
} as const

export type RingKind = keyof typeof RING_LABELS
export const RING_KINDS = Object.keys(RING_LABELS) as [RingKind, ...RingKind[]]

/** Those with a "Ring Power", which can be used once per game. The others only have an effect that is always on. */
const WITH_POWER: ReadonlySet<RingKind> = new Set<RingKind>([
  'negacion',
  'energia',
  'intuicion',
  'posibilidades',
  'proteccion',
  'resiliencia',
])
export const hasPower = (kind: RingKind) => WITH_POWER.has(kind)

export const RINGS_PER_PLAYER = 2
/** The power of Energía: "Up to 3 cards in your hand become [instant]". */
export const ENERGY_CARDS = 3

/** The rings that make their owner count turns, and up to which: then something happens and it starts again. */
export const RING_COUNTERS: Partial<Record<RingKind, number>> = {
  posibilidades: 3, // "Every 3 of your turns you can draw a card for free"
}

/** Up to which number a ring counts, if it does. Trucos counts while it copies one that does. */
export const counterMax = ({ kind, copies }: Ring) => RING_COUNTERS[copies ?? kind]

/** "Fuego": in a list of rings, "Anillo de" on each one only takes room. */
export const shortRingName = (kind: RingKind) => RING_LABELS[kind].replace(/^Anillo de (l[ao]s )?/, '')

/** From the last one, + goes to 1: that is already the next turn. Null below zero. */
export function nextCounter({ counter = 0 }: Ring, by: 1 | -1, max: number): number | null {
  if (counter + by < 0) return null
  return counter + by > max ? 1 : counter + by
}

export interface Ring {
  kind: RingKind
  /** Its Ring Power was used. Absent if it wasn't. */
  used?: true
  /** Only on Trucos: the ring of another player that it has become, without its Ring Power. */
  copies?: RingKind
  /** What RING_COUNTERS says this ring counts. Absent is zero. */
  counter?: number
}

/** Random rings for each of these players. There are enough for a full table. */
export function dealRings(playerIds: readonly string[], rng: Rng): Map<string, Ring[]> {
  const pool = shuffle(RING_KINDS, rng)
  return new Map(playerIds.map((id) => [id, pool.splice(-RINGS_PER_PLAYER).map((kind) => ({ kind }))]))
}

/** A random one that nobody in `taken` has. */
export function randomRing(taken: readonly Ring[], rng: Rng): Ring | null {
  const left = RING_KINDS.filter((kind) => !taken.some((r) => r.kind === kind))
  return left.length > 0 ? { kind: left[Math.floor(rng() * left.length)] } : null
}

/** 'icon' is only the ring, for the corner of the table. 'large' is the card, to read it. */
export const ringImage = (kind: RingKind, size: 'icon' | 'large') =>
  `/rings/${size === 'icon' ? 'icons/' : ''}${kind}.webp`
