import type { CardId } from '../shared/game'
import type { VisibleCard } from '../shared/view'
import { CardButton } from './CardButton'

interface Props {
  cards: VisibleCard[]
  isSelected: (id: CardId) => boolean
  onSelect: (id: CardId) => void
  /** It is listed, and can be read, but not selected. */
  isDisabled?: (card: VisibleCard) => boolean
}

/** A list of selectable face-up cards (a pile being searched, or a hand being shown). */
export function CardRow({ cards, isSelected, onSelect, isDisabled }: Props) {
  return (
    <ul className="card-row">
      {cards.map((c) => (
        <li key={c.id}>
          {/* Not `disabled`: then it would get no hover or focus, which show it large. */}
          <CardButton
            card={c}
            selected={isSelected(c.id)}
            onSelect={(id) => !isDisabled?.(c) && onSelect(id)}
            aria-disabled={isDisabled?.(c) || undefined}
          />
        </li>
      ))}
    </ul>
  )
}
