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
export const RING_KINDS = Object.keys(RING_LABELS) as RingKind[]
export const RINGS_PER_PLAYER = 2

export interface Ring {
  kind: RingKind
}

/** Random rings for each of these players. There are enough for a full table. */
export function dealRings(playerIds: readonly string[], rng: Rng): Map<string, Ring[]> {
  const pool = shuffle(RING_KINDS, rng)
  return new Map(playerIds.map((id) => [id, pool.splice(-RINGS_PER_PLAYER).map((kind) => ({ kind }))]))
}

/** 'icon' is only the ring, for the corner of the table. 'large' is the card, to read it. */
export const ringImage = (kind: RingKind, size: 'icon' | 'large') =>
  `/rings/${size === 'icon' ? 'icons/' : ''}${kind}.webp`
