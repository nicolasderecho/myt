import type { Rng } from './rng'

// Themed after the game's magic setting.
const TITLES = ['Mago', 'Bruja', 'Hechicero', 'Druida', 'Alquimista', 'Nigromante', 'Oráculo', 'Chamán', 'Vidente', 'Brujo']
const ADJECTIVES = ['Veloz', 'Sabio', 'Oscuro', 'Ardiente', 'Helado', 'Astuto', 'Errante', 'Místico', 'Audaz', 'Sombrío', 'Radiante', 'Furtivo']

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)]

/** A random display name like "Mago Veloz". Placeholder until a settings screen exists. */
export function randomPlayerName(rng: Rng): string {
  return `${pick(TITLES, rng)} ${pick(ADJECTIVES, rng)}`
}
