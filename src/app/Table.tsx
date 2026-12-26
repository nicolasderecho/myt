/** The shared table: a drop target, holding cards that can be dragged around. */
import { pointerIntersection } from '@dnd-kit/collision'
import { useDraggable, useDroppable } from '@dnd-kit/react'
import type { CSSProperties, Ref } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { TableCardView } from '../shared/view'
import { Card } from './Card'
import { TABLE_ID, type DragSource } from './dnd'

/** A card I just dropped, shown in place until the server confirms the move. */
export type Dropped = { id: CardId; x: number; y: number; version: number } | null

interface Props {
  ref: Ref<HTMLElement>
  cards: TableCardView[]
  dropped: Dropped
  selectedId?: CardId
  onSelect: (id: CardId) => void
  onFlip: (id: CardId) => void
}

export function Table({ ref, cards, dropped, selectedId, onSelect, onFlip }: Props) {
  const { ref: dropRef, isDropTarget } = useDroppable({
    id: TABLE_ID,
    // Only the pointer counts. By default an overlapping card would be enough.
    collisionDetector: pointerIntersection,
  })
  return (
    <section aria-label="Mesa" className={`table${isDropTarget ? ' drop-target' : ''}`} ref={ref}>
      {/* Fills the table. Separate because the section's ref belongs to our parent. */}
      <div className="table-drop-area" ref={dropRef} />
      {cards.map((c) => (
        <TableCard
          key={c.id}
          card={dropped?.id === c.id ? { ...c, x: dropped.x, y: dropped.y } : c}
          justDropped={dropped?.id === c.id}
          selected={selectedId === c.id}
          onSelect={onSelect}
          onFlip={onFlip}
        />
      ))}
    </section>
  )
}

function TableCard(props: {
  card: TableCardView
  justDropped: boolean
  selected: boolean
  onSelect: (id: CardId) => void
  onFlip: (id: CardId) => void
}) {
  const { card: c, selected } = props
  const { ref } = useDraggable<DragSource>({
    id: `table:${c.id}`,
    data: { from: 'table', cardId: c.id },
  })
  return (
    // A div with role="button" rather than a <button>: buttons have quirky
    // pointer/drag behavior across browsers. Keyboard support is added by hand.
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={c.kind ? CARD_LABELS[c.kind] : 'Carta boca abajo'}
      aria-pressed={selected}
      data-zoom-kind={c.faceUp ? c.kind : undefined}
      className={`table-card${props.justDropped ? ' just-dropped' : ''}`}
      style={{ '--x': `${c.x * 100}%`, '--y': `${c.y * 100}%` } as CSSProperties}
      onClick={() => props.onSelect(c.id)}
      onDoubleClick={() => props.onFlip(c.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          props.onSelect(c.id)
        }
      }}
    >
      <Card kind={c.kind} faceUp={c.faceUp} rotated={c.rotated} selected={selected} />
    </div>
  )
}
