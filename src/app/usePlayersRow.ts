/**
 * Whether the row with "Salir" and the players is shown. The corners of the table say the
 * same, so phones start without it. Once I choose, this browser remembers it.
 */
import { useState } from 'react'

const KEY = 'myt.showPlayers'

export function usePlayersRow() {
  const [shown, setShown] = useState(() => read() ?? !isPhone())

  function toggle() {
    setShown(!shown)
    try {
      localStorage.setItem(KEY, String(!shown))
    } catch {
      // private mode / storage disabled: it just won't be remembered
    }
  }
  return [shown, toggle] as const
}

function read(): boolean | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === null ? null : value === 'true'
  } catch {
    return null
  }
}

/** The same width as in index.css. There is no matchMedia in jsdom. */
const isPhone = () => window.matchMedia?.('(max-width: 640px)').matches ?? false
