import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { useCloseRequest } from './useCloseRequest'

export interface MenuItem {
  label: string
  onSelect: () => void
}

interface Props {
  /** Where the pointer was, in viewport pixels. */
  x: number
  y: number
  items: MenuItem[]
  onClose: () => void
}

/** Context menu of a pile (deck or discard), opened with right click. */
export function PileMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useCloseRequest(onClose)

  // Focus the first item, so the menu works from the keyboard.
  useEffect(() => ref.current?.querySelector('button')?.focus(), [])

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step) {
      e.preventDefault()
      const buttons = [...ref.current!.querySelectorAll('button')]
      const current = buttons.findIndex((b) => b === document.activeElement)
      buttons.at((current + step) % buttons.length)?.focus() // at(-1) wraps to the last
    } else if (e.key === 'Tab') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <>
      {/* Covers the page, so a click outside the menu only closes it. Otherwise the
          same click would also reach what is below, e.g. the deck, and draw a card. */}
      <div
        className="pile-menu-backdrop"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault()
          onClose()
        }}
      />
      <div
        ref={ref}
        role="menu"
        className="pile-menu"
        // CSS clamps x and y so the menu never overflows the screen edge.
        style={{ '--x': `${x}px`, '--y': `${y}px`, '--items': items.length } as CSSProperties}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => e.preventDefault()}
      >
        {items.map(({ label, onSelect }) => (
          <button
            key={label}
            role="menuitem"
            onClick={() => {
              onClose()
              onSelect()
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  )
}
