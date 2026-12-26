import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'

interface Props {
  /** Where the pointer was, in viewport pixels. */
  x: number
  y: number
  onSearch: () => void
  onClose: () => void
}

/** Context menu of a pile (deck or discard), opened with right click. */
export function PileMenu({ x, y, onSearch, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  // Focus the first item, so the menu works from the keyboard.
  useEffect(() => ref.current?.querySelector('button')?.focus(), [])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    addEventListener('pointerdown', onPointerDown)
    return () => removeEventListener('pointerdown', onPointerDown)
  }, [onClose])

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Escape' && e.key !== 'Tab') return
    e.preventDefault()
    onClose()
  }

  return (
    <div
      ref={ref}
      role="menu"
      className="pile-menu"
      // CSS clamps these so the menu never overflows the screen edge.
      style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button role="menuitem" onClick={onSearch}>
        Buscar
      </button>
    </div>
  )
}
