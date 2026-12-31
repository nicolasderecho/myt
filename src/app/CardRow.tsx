import type { CardId } from '../shared/game'
import type { VisibleCard } from '../shared/view'
import { CardButton } from './CardButton'

interface Props {
  cards: VisibleCard[]
  isSelected: (id: CardId) => boolean
  onSelect: (id: CardId) => void
}

/** A list of selectable face-up cards (a pile being searched, or a hand being shown). */
export function CardRow({ cards, isSelected, onSelect }: Props) {
  return (
    <ul className="card-row">
      {cards.map((c) => (
        <li key={c.id}>
          <CardButton card={c} selected={isSelected(c.id)} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  )
}
