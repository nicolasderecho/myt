import { useState } from 'react'
import { CARD_LABELS, cardImage, type CardKind } from '../shared/cards'

interface Props {
  /** Undefined = we are not allowed to know what this card is. */
  kind?: CardKind
  faceUp: boolean
  rotated?: boolean
  selected?: boolean
  /** The surrounding control already has a label (e.g. the deck button). */
  decorative?: boolean
}

/**
 * A card with two faces and a CSS 3D flip (`rotateY` + `backface-visibility`).
 * Pure DOM/CSS: runs on the GPU compositor, cheap even on old phones.
 */
export function Card({ kind, faceUp, rotated = false, selected = false, decorative = false }: Props) {
  const showFront = faceUp && kind
  // Turning face down also takes the kind away (it's secret again), but the front
  // must stay visible for the first half of the turn. Keep it until that ends.
  const [frontKind, setFrontKind] = useState(kind)
  if (kind && kind !== frontKind) setFrontKind(kind)
  const className = ['card', showFront ? '' : 'flipped', rotated ? 'rotated' : '', selected ? 'selected' : '']
    .filter(Boolean)
    .join(' ')
  return (
    // data-zoom-kind opts this card into the Alt+hover zoom (face-up only).
    <div className={className} data-zoom-kind={showFront ? kind : undefined}>
      <div className="card-inner" onTransitionEnd={() => setFrontKind(kind)}>
        {frontKind && (
          <img
            className="card-face card-front"
            src={cardImage(frontKind)}
            alt={showFront && !decorative ? CARD_LABELS[kind] : ''}
            aria-hidden={!showFront}
            draggable={false}
          />
        )}
        <img
          className="card-face card-back"
          src={cardImage(null)}
          alt={showFront || decorative ? '' : 'Carta boca abajo'}
          aria-hidden={!!showFront}
          draggable={false}
        />
      </div>
    </div>
  )
}
