/**
 * Keys that act on a card: F flips (as in Tabletop Simulator), E and R rotate. The card is the
 * one under the pointer, or else the selected one, or else the focused one (keyboard users).
 * Holding a repeatable key keeps acting on the card it started on.
 */
import { useEffect, useEffectEvent, useRef } from 'react'
import type { CardId } from '../shared/game'

/**
 * Least time between two steps while a key is held. The browser repeats `keydown` about 30 times
 * a second, depending on the computer: too fast to stop at an angle, and each step is a message.
 */
const REPEAT_MS = 100

interface Options {
  /** Cards the keys can act on. */
  ids: CardId[]
  selectedId?: CardId
  /** E.g. while a dialog covers the table. */
  disabled: boolean
  /** What each key does, by its lowercase name. */
  keys: Record<string, (id: CardId) => void>
  /** Keys that keep acting while held down. For the others, holding counts as one press. */
  repeatable: string[]
}

export function useCardKeys({ ids, selectedId, disabled, keys, repeatable }: Options) {
  // A ref, not state: hovering shouldn't re-render the table.
  const hoveredId = useRef<CardId | null>(null)

  /** The key being held, the card it acts on, and when it last did. */
  const held = useRef<{ key: string; id: CardId; at: number } | null>(null)

  /** The card a new press acts on. */
  function targetCard() {
    const focusedId = document.activeElement?.getAttribute('data-card-id')
    // Skip ids that are gone: a removed card never fires "pointerleave".
    return [hoveredId.current, selectedId, focusedId].find((c) => c && ids.includes(c))
  }

  /** The card a held key acts on now, if it is time for another step. */
  function heldCard(key: string) {
    const h = held.current
    if (!h || h.key !== key || !repeatable.includes(key) || !ids.includes(h.id)) return
    if (performance.now() - h.at >= REPEAT_MS) return h.id
  }

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const key = e.key.toLowerCase()
    // A new press ends the previous hold, so no "keyup" is needed (it is lost if the window changes).
    if (!e.repeat) held.current = null
    if (!Object.hasOwn(keys, key) || e.ctrlKey || e.metaKey || e.altKey) return
    if (disabled || isTyping(e.target)) return
    const id = e.repeat ? heldCard(key) : targetCard()
    if (!id) return
    e.preventDefault()
    held.current = { key, id, at: performance.now() }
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
