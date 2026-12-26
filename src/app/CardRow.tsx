import type { CardId } from '../shared/game'
import type { VisibleCard } from '../shared/view'
import { CardButton } from './CardButton'

interface Props {
  cards: VisibleCard[]
  selectedId?: CardId
  onSelect: (id: CardId) => void
}

/** A list of selectable face-up cards (a pile being searched). */
export function CardRow({ cards, selectedId, onSelect }: Props) {
  return (
    <ul className="card-row">
      {cards.map((c) => (
        <li key={c.id}>
          <CardButton card={c} selected={c.id === selectedId} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  )
}
