/**
 * Drag-and-drop glue: how a gesture (dnd-kit) becomes a game action.
 *
 * The decision itself is the pure `dropAction()`, unit-tested without a
 * browser. The gestures are tested in e2e/drag.spec.ts, because jsdom has no layout.
 */
import { KeyboardSensor, PointerSensor, type DragEndEvent } from '@dnd-kit/react'
import { isSortable } from '@dnd-kit/react/sortable'
import { Accessibility, AutoScroller, Feedback, PointerActivationConstraints, defaultPreset } from '@dnd-kit/dom'
import type { CardId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import { seenFrom } from '../shared/seats'

export const TABLE_ID = 'table'

/** What is being dragged. Attached to each draggable as its `data`. */
export type DragSource =
  | { from: 'table' | 'discard'; cardId: CardId }
  | { from: 'hand'; cardId: CardId; faceUp: boolean }
  | { from: 'deck' } // the client doesn't know which card is on top

export interface Drop {
  onTable: boolean
  /** Center of the dropped card on the shared table, normalized (0..1) and clamped to it. */
  at: { x: number; y: number }
  /** For hand cards: where the card started and where it is now. */
  hand?: { from: number; to: number }
}

/** The action a drop means, or null if it means nothing (the card goes back). */
export function dropAction(source: DragSource, drop: Drop): ClientAction | null {
  switch (source.from) {
    case 'table':
      // Overshooting the edge is common, so table cards just stop there.
      return { type: 'move', cardId: source.cardId, ...drop.at }
    case 'deck':
      return drop.onTable ? { type: 'playFromDeck', ...drop.at } : null
    case 'discard':
      return drop.onTable ? { type: 'play', cardId: source.cardId, ...drop.at, faceUp: true } : null
    case 'hand': {
      if (drop.onTable) return { type: 'play', cardId: source.cardId, ...drop.at, faceUp: source.faceUp }
      const { hand } = drop
      if (!hand || hand.from === hand.to) return null
      return { type: 'moveInHand', cardId: source.cardId, index: hand.to }
    }
  }
}

/** Translates dnd-kit's event into our `Drop`. */
export function readDrop(
  event: DragEndEvent,
  tableRect: Rect,
  handIds: CardId[],
  mySeat: number,
): { source: DragSource; drop: Drop } | null {
  const { source, target, shape } = event.operation
  if (event.canceled || !source || !shape) return null
  const data = source.data as DragSource
  const { x, y } = shape.current.center
  return {
    source: data,
    drop: {
      onTable: target?.id === TABLE_ID,
      at: seenFrom(mySeat, pointerToTablePosition(x, y, tableRect)),
      hand:
        data.from === 'hand' && isSortable(source)
          ? { from: handIds.indexOf(data.cardId), to: source.index }
          : undefined,
    },
  }
}

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** Screen pixels → normalized (0..1) coordinates of the table as I see it, clamped to it. */
export function pointerToTablePosition(clientX: number, clientY: number, rect: Rect) {
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  return {
    x: clamp((clientX - rect.left) / rect.width),
    y: clamp((clientY - rect.top) / rect.height),
  }
}

// --- dnd-kit configuration (module constants, so they are stable between renders) ---

/** Pixels the pointer must travel before a press becomes a drag (not a click). */
const distance = new PointerActivationConstraints.Distance({ value: 5 })

/**
 * Every draggable must name its sensors. One without a list uses all sensors ever
 * registered, including the hand's keyboard one, and Enter would pick it up.
 */
export const pointerSensors = [PointerSensor.configure({ activationConstraints: [distance] })]

/**
 * The hand also scrolls sideways, so on touch a quick swipe scrolls and a short
 * press picks the card up. Space picks up with the keyboard (Enter still selects).
 */
export const handSensors = [
  PointerSensor.configure({
    activationConstraints: (event) => [
      event.pointerType === 'touch'
        ? new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })
        : distance,
    ],
  }),
  KeyboardSensor.configure({
    keyboardCodes: { ...KeyboardSensor.defaults.keyboardCodes, start: ['Space'] },
  }),
]

const REPLACED: unknown[] = [Accessibility, AutoScroller, Feedback]

export const plugins = [
  // Accessibility is left out: it overwrites aria-pressed (our "selected" state)
  // and speaks English. Hand.tsx provides instructions and announcements instead.
  ...defaultPreset.plugins.filter((p) => !REPLACED.includes(p)),
  // Only the hand should scroll during a drag, not the sidebar.
  AutoScroller.configure({ threshold: { x: 0.2, y: 0 } }),
  // The default animation flies the card back to where it came from.
  Feedback.configure({ dropAnimation: null }),
]
