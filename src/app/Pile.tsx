/** The deck or the discard pile: click, right-click, or drag its top card away. */
import { useDraggable } from '@dnd-kit/react'
import type { ComponentProps } from 'react'
import type { CardKind } from '../shared/cards'
import { Card } from './Card'
import type { DragSource } from './dnd'

/** How a card in the pile looks: its kind, or 'back' when face down. */
type Face = CardKind | 'back'

interface Props extends ComponentProps<'button'> {
  name: string
  count: number
  top?: Face
  /** The card below the top one, uncovered while the top one is dragged. */
  next?: Face
  source: DragSource | null
}

export function Pile({ name, count, top, next, source, ...button }: Props) {
  const { ref, handleRef } = useDraggable<DragSource>({
    id: `pile:${name}`,
    data: source ?? undefined,
    disabled: !source,
  })
  const label = `${name} (${count})`

  return (
    <button {...button} ref={handleRef} className="pile" aria-label={label}>
      <div className="pile-cards">
        <PileFace face={next} />
        {top && (
          <div ref={ref} className="pile-top">
            <PileFace face={top} />
          </div>
        )}
      </div>
      <span className="pile-label">{label}</span>
    </button>
  )
}

function PileFace({ face }: { face?: Face }) {
  if (!face) return <div className="pile-empty" />
  return face === 'back' ? <Card faceUp={false} decorative /> : <Card kind={face} faceUp decorative />
}
