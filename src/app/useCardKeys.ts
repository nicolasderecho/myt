/**
 * Keys that act on a card: F flips (as in Tabletop Simulator), E and R rotate. The card is the
 * one under the pointer, or else the selected one, or else the focused one (keyboard users).
 */
import { useEffect, useEffectEvent, useRef } from 'react'
import type { CardId } from '../shared/game'

interface Options {
  /** Cards the keys can act on. */
  ids: CardId[]
  selectedId?: CardId
  /** E.g. while a dialog covers the table. */
  disabled: boolean
  /** What each key does, by its lowercase name. */
  keys: Record<string, (id: CardId) => void>
}

export function useCardKeys({ ids, selectedId, disabled, keys }: Options) {
  // A ref, not state: hovering shouldn't re-render the table.
  const hoveredId = useRef<CardId | null>(null)

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const key = e.key.toLowerCase()
    // `repeat`: holding a key down counts as one press.
    if (!Object.hasOwn(keys, key) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (disabled || isTyping(e.target)) return
    const focusedId = document.activeElement?.getAttribute('data-card-id')
    // Skip ids that are gone: a removed card never fires "pointerleave".
    const id = [hoveredId.current, selectedId, focusedId].find((c) => c && ids.includes(c))
    if (!id) return
    e.preventDefault()
    keys[key](id)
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

/** Number fields don't count: letters mean nothing there, and they keep the focus after use. */
function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && target.matches('input:not([type=number]), textarea')
}
