import type { ComponentProps } from 'react'
import type { CardId } from '../shared/game'
import type { VisibleCard } from '../shared/view'
import { Card } from './Card'

interface Props extends Omit<ComponentProps<'button'>, 'onSelect'> {
  card: VisibleCard
  selected: boolean
  onSelect: (id: CardId) => void
}

/** A face-up card that can be selected. */
export function CardButton({ card, selected, onSelect, ...rest }: Props) {
  return (
    <button className="card-button" aria-pressed={selected} onClick={() => onSelect(card.id)} {...rest}>
      <Card kind={card.kind} faceUp selected={selected} />
    </button>
  )
}
