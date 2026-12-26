/**
 * Alt + hover → zoomed card preview (like Tabletop Simulator's "alt to zoom").
 *
 * Two independent pieces of state, combined:
 *  - is Alt held?        (window keydown/keyup)
 *  - which card is under the pointer?  (one delegated `pointerover` handler)
 * so it works in either order: hover then press Alt, or hold Alt then move.
 *
 * Every card says what it is showing in `data-zoom-face`: its kind, or "back".
 * A face-down card zooms its back, so nothing secret leaks.
 */
import { useEffect, useLayoutEffect, useState, type PointerEvent } from 'react'
import type { CardKind } from '../shared/cards'

/** What a card is showing right now. */
export type CardFace = CardKind | 'back'

export interface Zoom {
  face: CardFace
  /** Side of the screen to show the preview on: opposite the pointer. */
  side: 'left' | 'right'
}

export function useCardZoom() {
  const [altHeld, setAltHeld] = useState(false)
  const [hovered, setHovered] = useState<{ card: Element; side: Zoom['side'] } | null>(null)
  const [face, setFace] = useState<CardFace | null>(null)

  // A card can flip or leave while the pointer stays still, and the browser
  // sends no pointer event for that. So remember the element, not what it
  // showed, and read it again after every render (hence no dependency list).
  useLayoutEffect(() => {
    const card = hovered?.card
    setFace(card?.isConnected ? (card.getAttribute('data-zoom-face') as CardFace | null) : null)
  })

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
    const card = (e.target as Element).closest('[data-zoom-face]')
    setHovered(card && { card, side: e.clientX < window.innerWidth / 2 ? 'right' : 'left' })
  }

  function onPointerLeave() {
    setHovered(null)
  }

  const zoom: Zoom | null = altHeld && hovered && face ? { face, side: hovered.side } : null
  return { zoom, onPointerOver, onPointerLeave }
}
