/** My hand: select a card, drag it to reorder, or drag it onto the table. */
import { useDragDropMonitor } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { useId, useState } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { VisibleCard } from '../shared/view'
import { CardButton } from './CardButton'
import { handSensors, type DragSource } from './dnd'

interface Props {
  cards: VisibleCard[]
  selectedId?: CardId
  onSelect: (id: CardId) => void
}

export function Hand({ cards, selectedId, onSelect }: Props) {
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
            onSelect={onSelect}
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
  card: VisibleCard
  index: number
  group: string
  selected: boolean
  onSelect: (id: CardId) => void
  helpId: string
}) {
  const { card, index } = props
  const { ref, handleRef } = useSortable<DragSource>({
    id: `hand:${card.id}`,
    index,
    group: props.group,
    type: 'hand',
    accept: 'hand', // cards dragged from elsewhere don't push these aside
    data: { from: 'hand', cardId: card.id },
    sensors: handSensors,
  })

  return (
    <li ref={ref}>
      <CardButton
        ref={handleRef}
        card={card}
        selected={props.selected}
        onSelect={props.onSelect}
        aria-describedby={props.helpId}
      />
    </li>
  )
}

/** Tells screen readers what a keyboard drag is doing. */
function DragAnnouncer({ cards }: { cards: VisibleCard[] }) {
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
