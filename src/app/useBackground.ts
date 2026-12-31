/** The background of the table. Only on my screen: this browser remembers it, and nobody else is told. */
import { useState } from 'react'

/** How each one looks is in index.css (`data-background`). The first is the default. */
export const BACKGROUNDS = [
  { id: 'green', label: 'Verde' },
  { id: 'dark-wood', label: 'Madera oscura' },
  { id: 'brown-wood', label: 'Madera marrón' },
  { id: 'light-wood', label: 'Madera clara' },
] as const
export type Background = (typeof BACKGROUNDS)[number]['id']

const KEY = 'myt.background'

export function useBackground() {
  const [background, setBackground] = useState(read)

  function choose(id: Background) {
    setBackground(id)
    try {
      localStorage.setItem(KEY, id)
    } catch {
      // private mode / storage disabled: it just won't be remembered
    }
  }
  return [background, choose] as const
}

function read(): Background {
  try {
    const saved = localStorage.getItem(KEY)
    return BACKGROUNDS.find((b) => b.id === saved)?.id ?? BACKGROUNDS[0].id
  } catch {
    return BACKGROUNDS[0].id
  }
}
