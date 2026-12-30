/**
 * Touch screens: hold a finger still on a card → large preview, until the next tap.
 *
 * Holding is also how a card of my hand is picked up, so what tells a zoom from a drag is
 * movement, not time. This only watches the finger and never gets in the way of dnd-kit: as
 * soon as it moves, the zoom goes away and the drag, which had its own events, simply goes on.
 */
import { useCallback, useEffect, useState } from 'react'
import type { CardKind } from '../shared/cards'

/** Longer than picking up a card of the hand (250 ms, see dnd.ts), so a normal drag never zooms. */
const HOLD_MS = 500
/** A finger is never completely still. The same distance that starts a drag. */
const TOLERANCE_PX = 5

export function useTouchZoom() {
  const [kind, setKind] = useState<CardKind | null>(null)
  const close = useCallback(() => setKind(null), [])

  useEffect(() => {
    let press: { id: number; x: number; y: number; timer: number } | null = null
    /** The finger that opened the zoom may still send a click, which would select the card or close it. */
    let ignoreClick = false

    function endPress() {
      clearTimeout(press?.timer)
      press = null
    }

    function onDown(e: PointerEvent) {
      if (!e.isPrimary) return
      endPress()
      ignoreClick = false
      const pressed = e.pointerType === 'touch' ? cardAt(e.target as Element) : null
      if (!pressed) return
      const open = () => {
        ignoreClick = true
        setKind(pressed)
      }
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: window.setTimeout(open, HOLD_MS) }
    }

    function onMove(e: PointerEvent) {
      if (e.pointerId !== press?.id) return
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= TOLERANCE_PX) return
      endPress()
      setKind(null)
    }

    /** The browser took the finger over, to scroll. */
    function onCancel(e: PointerEvent) {
      if (e.pointerId !== press?.id) return
      endPress()
      setKind(null)
    }

    function onUp(e: PointerEvent) {
      if (e.pointerId === press?.id) endPress() // the zoom stays, if it is open
    }

    function onClick(e: MouseEvent) {
      if (!ignoreClick) return
      ignoreClick = false
      e.preventDefault()
      e.stopPropagation()
    }

    /** Android also opens its own menu on a long press. */
    function onContextMenu(e: Event) {
      if (press) e.preventDefault()
    }

    // On the window and in the capture phase: before dnd-kit, which stops some of these events.
    const abort = new AbortController()
    const options = { capture: true, signal: abort.signal }
    addEventListener('pointerdown', onDown, options)
    addEventListener('pointermove', onMove, options)
    addEventListener('pointerup', onUp, options)
    addEventListener('pointercancel', onCancel, options)
    addEventListener('click', onClick, options)
    addEventListener('contextmenu', onContextMenu, options)
    return () => {
      endPress()
      abort.abort()
    }
  }, [])

  return { touchZoom: kind, closeTouchZoom: close }
}

/** The card under the finger, unless it is face down or a pile (which has its own long press). */
function cardAt(target: Element): CardKind | null {
  if (target.closest('.pile')) return null
  const card =
    target.closest('[data-zoom-face]') ?? target.closest('[data-card-id]')?.querySelector('[data-zoom-face]')
  const face = card?.getAttribute('data-zoom-face')
  return face && face !== 'back' ? (face as CardKind) : null
}
