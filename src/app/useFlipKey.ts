/**
 * "F" flips a card on the table or in my hand, like in Tabletop Simulator: the one under the pointer,
 * or else the selected one, or else the focused one (keyboard users).
 */
import { useEffect, useEffectEvent, useRef } from 'react'
import type { CardId } from '../shared/game'

interface Options {
  /** Cards that can be flipped. */
  ids: CardId[]
  selectedId?: CardId
  /** E.g. while a dialog covers the table. */
  disabled: boolean
  onFlip: (id: CardId) => void
}

export function useFlipKey({ ids, selectedId, disabled, onFlip }: Options) {
  // A ref, not state: hovering shouldn't re-render the table.
  const hoveredId = useRef<CardId | null>(null)

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== 'f' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (disabled || isTyping(e.target)) return
    const focusedId = document.activeElement?.getAttribute('data-card-id')
    // Skip ids that are gone: a removed card never fires "pointerleave".
    const id = [hoveredId.current, selectedId, focusedId].find((c) => c && ids.includes(c))
    if (!id) return
    e.preventDefault()
    onFlip(id)
  })

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e)
    addEventListener('keydown', listener)
    return () => removeEventListener('keydown', listener)
  }, [])

  return (id: CardId | null) => {
    hoveredId.current = id
  }
}

/** Number fields don't count: "f" means nothing there, and they keep the focus after use. */
function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && target.matches('input:not([type=number]), textarea')
}
