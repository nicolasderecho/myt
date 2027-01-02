import type { ComponentProps } from 'react'
import type { CardId } from '../shared/game'
import type { HandCardView } from '../shared/view'
import { Card } from './Card'

interface Props extends Omit<ComponentProps<'button'>, 'onSelect'> {
  card: HandCardView
  selected: boolean
  faceUp?: boolean
  onSelect: (id: CardId) => void
}

/** One of my cards, or one in a pile I'm searching, that can be selected. */
export function CardButton({ card, selected, faceUp = true, onSelect, ...rest }: Props) {
  return (
    <button className="card-button" aria-pressed={selected} onClick={() => onSelect(card.id)} {...rest}>
      <Card kind={card.kind} faceUp={faceUp} selected={selected} />
      {card.instant && <img className="instant-mark" src="/tokens/instant.svg" alt="(instantánea)" draggable={false} />}
    </button>
  )
}
