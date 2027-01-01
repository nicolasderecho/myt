/** The deck or the discard pile: click, right-click, or drag its top card away. */
import { useDraggable } from '@dnd-kit/react'
import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { Card } from './Card'
import { pointerSensors, type DragSource } from './dnd'
import type { CardFace } from './useCardZoom'

interface Props extends ComponentProps<'button'> {
  name: string
  count: number
  top?: CardFace
  /** The card below the top one, uncovered while the top one is dragged. */
  next?: CardFace
  source: DragSource | null
  /** Shows a ⋯ button. iPhones have no right click, nor a long press that acts as one. */
  onMore?: (e: MouseEvent<HTMLElement>) => void
  /** Drawn over the cards. */
  children?: ReactNode
}

export function Pile({ name, count, top, next, source, onMore, children, ...button }: Props) {
  const { ref, handleRef } = useDraggable<DragSource>({
    id: `pile:${name}`,
    data: source ?? undefined,
    disabled: !source,
    sensors: pointerSensors,
  })
  const label = `${name} (${count})`

  return (
    <div className="pile-wrap">
      <button {...button} ref={handleRef} className="pile" aria-label={label}>
        <div className="pile-cards">
          <PileFace face={next} />
          {top && (
            <div ref={ref} className="pile-top">
              <PileFace face={top} />
            </div>
          )}
          {children}
        </div>
        <span className="pile-label">{label}</span>
        {/* On phones, instead of the other one and over the card (index.css), so it takes no room below. */}
        <span className={`pile-label short${count ? '' : ' empty'}`}>{count || name}</span>
      </button>
      {/* Beside the pile, not in it: a button can't contain another one. */}
      {onMore && (
        <button
          className="pile-more"
          aria-label={`Opciones del ${name.toLowerCase()}`}
          aria-haspopup="menu"
          onClick={onMore}
        >
          ⋯
        </button>
      )}
    </div>
  )
}

function PileFace({ face }: { face?: CardFace }) {
  if (!face) return <div className="pile-empty" />
  return face === 'back' ? <Card faceUp={false} decorative /> : <Card kind={face} faceUp decorative />
}
