/** My hand: select a card, flip it, drag it to reorder, or drag it onto the table. */
import { useDragDropMonitor } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { useId, useState } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { HandCardView } from '../shared/view'
import { CardButton } from './CardButton'
import { handSensors, type DragSource } from './dnd'

interface Props {
  cards: HandCardView[]
  selectedId?: CardId
  /** Cards I turned face down. They are played that way. */
  faceDownIds: ReadonlySet<CardId>
  onSelect: (id: CardId) => void
  onFlip: (id: CardId) => void
  onHover: (id: CardId | null) => void
}

export function Hand({ cards, selectedId, faceDownIds, onSelect, onFlip, onHover }: Props) {
  const helpId = useId()
  // While dragging, dnd-kit renumbers the cards itself, and afterwards takes our
  // index back only if `index` or `group` changed. A group named after the hand's
  // contents makes every card resync whenever the hand changes.
  const group = `hand:${cards.map((c) => c.id).join()}`
  return (
    <section aria-label="Mi mano" className="hand">
      <ul className="card-row">
        {cards.map((c, i) => (
          <HandCard
            key={c.id}
            card={c}
            index={i}
            group={group}
            selected={c.id === selectedId}
            faceUp={!faceDownIds.has(c.id)}
            onSelect={onSelect}
            onFlip={onFlip}
            onHover={onHover}
            helpId={helpId}
          />
        ))}
      </ul>
      <p id={helpId} hidden>
        Espacio para levantar la carta, flechas para moverla, Espacio para soltarla y Escape para
        cancelar.
      </p>
      <DragAnnouncer cards={cards} />
    </section>
  )
}

function HandCard(props: {
  card: HandCardView
  index: number
  group: string
  selected: boolean
  faceUp: boolean
  onSelect: (id: CardId) => void
  onFlip: (id: CardId) => void
  onHover: (id: CardId | null) => void
  helpId: string
}) {
  const { card, index, faceUp } = props
  const { ref, handleRef } = useSortable<DragSource>({
    id: `hand:${card.id}`,
    index,
    group: props.group,
    type: 'hand',
    accept: 'hand', // cards dragged from elsewhere don't push these aside
    data: { from: 'hand', cardId: card.id, faceUp },
    sensors: handSensors,
  })

  return (
    <li ref={ref}>
      <CardButton
        ref={handleRef}
        card={card}
        selected={props.selected}
        faceUp={faceUp}
        onSelect={props.onSelect}
        onDoubleClick={() => props.onFlip(card.id)}
        onPointerEnter={() => props.onHover(card.id)}
        onPointerLeave={() => props.onHover(null)}
        data-card-id={card.id}
        aria-describedby={props.helpId}
      />
    </li>
  )
}

/** Tells screen readers what a keyboard drag is doing. */
function DragAnnouncer({ cards }: { cards: HandCardView[] }) {
  const [message, setMessage] = useState('')
  const nameOf = (data: DragSource) => {
    const card = data.from === 'hand' && cards.find((c) => c.id === data.cardId)
    return card ? CARD_LABELS[card.kind] : null
  }

  useDragDropMonitor({
    onDragStart({ operation: { source } }) {
      const name = source && nameOf(source.data as DragSource)
      if (name) setMessage(`${name}: levantada`)
    },
    onDragEnd({ canceled, operation: { source } }) {
      const name = source && nameOf(source.data as DragSource)
      if (!name) return
      if (canceled) setMessage(`${name}: movimiento cancelado`)
      else if (isSortable(source)) setMessage(`${name}: soltada, posición ${source.index + 1}`)
    },
  })

  return (
    <p role="status" className="visually-hidden">
      {message}
    </p>
  )
}
