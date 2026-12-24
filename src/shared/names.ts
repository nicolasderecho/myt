import type { Rng } from './rng'

// Themed after the game's magic setting. Spanish adjectives agree in gender
// with the noun, so each title carries its gender and each adjective both forms.
type Gender = 'm' | 'f'
const TITLES: ReadonlyArray<[string, Gender]> = [
  ['Mago', 'm'],
  ['Bruja', 'f'],
  ['Hechicero', 'm'],
  ['Hechicera', 'f'],
  ['Druida', 'm'],
  ['Alquimista', 'm'],
  ['Nigromante', 'm'],
  ['Vidente', 'f'],
  ['Chamán', 'm'],
  ['Brujo', 'm'],
]
const ADJECTIVES: ReadonlyArray<Record<Gender, string>> = [
  { m: 'Veloz', f: 'Veloz' },
  { m: 'Sabio', f: 'Sabia' },
  { m: 'Oscuro', f: 'Oscura' },
  { m: 'Ardiente', f: 'Ardiente' },
  { m: 'Helado', f: 'Helada' },
  { m: 'Astuto', f: 'Astuta' },
  { m: 'Errante', f: 'Errante' },
  { m: 'Místico', f: 'Mística' },
  { m: 'Audaz', f: 'Audaz' },
  { m: 'Sombrío', f: 'Sombría' },
  { m: 'Radiante', f: 'Radiante' },
  { m: 'Furtivo', f: 'Furtiva' },
]

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)]

/** A random display name like "Mago Veloz" or "Bruja Helada". Placeholder until a settings screen exists. */
export function randomPlayerName(rng: Rng): string {
  const [title, gender] = pick(TITLES, rng)
  return `${title} ${pick(ADJECTIVES, rng)[gender]}`
}
