/**
 * Alt + hover → zoomed card preview (like Tabletop Simulator's "alt to zoom").
 *
 * Two independent pieces of state, combined:
 *  - is Alt held?        (window keydown/keyup)
 *  - which card is under the pointer?  (one delegated `pointerover` handler)
 * so it works in either order: hover then press Alt, or hold Alt then move.
 *
 * Cards opt in by rendering `data-zoom-kind="<kind>"` — only face-up cards do,
 * so a face-down card can never be zoomed (nothing secret leaks).
 */
import { useEffect, useState, type PointerEvent } from 'react'
import type { CardKind } from '../shared/cards'

export interface Zoom {
  kind: CardKind
  /** Side of the screen to show the preview on: opposite the pointer. */
  side: 'left' | 'right'
}

export function useCardZoom() {
  const [altHeld, setAltHeld] = useState(false)
  const [hovered, setHovered] = useState<Zoom | null>(null)

  useEffect(() => {
    const onKey = (pressed: boolean) => (e: KeyboardEvent) => {
      if (e.key !== 'Alt') return
      // Stops Firefox/Windows from focusing the browser menu bar on Alt.
      e.preventDefault()
      setAltHeld(pressed)
    }
    const down = onKey(true)
    const up = onKey(false)
    // Alt+Tab: the window loses focus and never receives the keyup.
    const reset = () => setAltHeld(false)
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', reset)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', reset)
    }
  }, [])

  /** Attach to a container: tracks which zoomable card the pointer is over. */
  function onPointerOver(e: PointerEvent) {
    const target = (e.target as Element).closest('[data-zoom-kind]')
    const kind = target?.getAttribute('data-zoom-kind') as CardKind | null | undefined
    setHovered(kind ? { kind, side: e.clientX < window.innerWidth / 2 ? 'right' : 'left' } : null)
  }

  function onPointerLeave() {
    setHovered(null)
  }

  return { zoom: altHeld ? hovered : null, onPointerOver, onPointerLeave }
}
