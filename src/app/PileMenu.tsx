import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { useCloseRequest } from './useCloseRequest'

export interface MenuItem {
  label: string
  onSelect: () => void
  /** Shown instead of the label, which is still its name for screen readers. */
  icon?: string
  /** For what is pressed several times in a row: the menu stays open, and three of these share a line. */
  repeatable?: boolean
  /** Red: it affects everyone and can't be undone. */
  danger?: boolean
  /** For an option that is on or off: a ✓ says which. */
  checked?: boolean
  /** Can't be used now, but it is shown so that players know it exists. */
  disabled?: boolean
}

interface Props {
  /** Where the pointer was, in viewport pixels. */
  x: number
  y: number
  items: MenuItem[]
  onClose: () => void
}

/** The menu of a pile (right click or ⋯), and also of a card, my orbs and gems, and the game (☰). */
export function PileMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const repeatable = items.filter((item) => item.repeatable).length
  const lines = items.length - repeatable + Math.ceil(repeatable / 3)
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
        style={{ '--x': `${x}px`, '--y': `${y}px`, '--lines': lines } as CSSProperties}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => e.preventDefault()}
      >
        {items.map(({ label, onSelect, icon, repeatable, danger, checked, disabled }) => (
          <button
            key={label}
            role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={checked}
            // Not `disabled`: the arrow keys couldn't reach it, nor a screen reader say that it exists.
            aria-disabled={disabled}
            className={repeatable ? 'repeatable' : danger ? 'danger' : undefined}
            aria-label={icon && label}
            onClick={() => {
              if (disabled) return
              if (!repeatable) onClose()
              onSelect()
            }}
          >
            {icon ?? label}
          </button>
        ))}
      </div>
    </>
  )
}
