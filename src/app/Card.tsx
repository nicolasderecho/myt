import { useContext, useState, type ReactNode } from 'react'
import { CARD_LABELS, cardImage, type CardKind } from '../shared/cards'
import { GameContext } from './GameContext'

interface Props {
  /** Undefined = we are not allowed to know what this card is. */
  kind?: CardKind
  faceUp: boolean
  /** Degrees, clockwise. */
  rotation?: number
  selected?: boolean
  /** The surrounding control already has a label (e.g. the deck button). */
  decorative?: boolean
  /** Drawn on top, and turned with the card. */
  children?: ReactNode
}

/**
 * A card with two faces and a CSS 3D flip (`rotateY` + `backface-visibility`).
 * Pure DOM/CSS: runs on the GPU compositor, cheap even on old phones.
 */
export function Card({ kind, faceUp, rotation = 0, selected = false, decorative = false, children }: Props) {
  const game = useContext(GameContext)
  const showFront = faceUp && kind
  // Turning face down also takes the kind away (it's secret again), but the front
  // must stay visible for the first half of the turn. Keep it until that ends.
  const [frontKind, setFrontKind] = useState(kind)
  if (kind && kind !== frontKind) setFrontKind(kind)
  const className = ['card', showFront ? '' : 'flipped', selected ? 'selected' : '']
    .filter(Boolean)
    .join(' ')
  return (
    // data-zoom-face: what the Alt+hover zoom should show (see useCardZoom).
    <div
      className={className}
      style={rotation ? { transform: `rotate(${rotation}deg)` } : undefined}
      data-zoom-face={showFront ? kind : 'back'}
    >
      <div className="card-inner" onTransitionEnd={() => setFrontKind(kind)}>
        {frontKind && (
          <img
            className="card-face card-front"
            src={cardImage(frontKind, game)}
            alt={showFront && !decorative ? CARD_LABELS[kind] : ''}
            aria-hidden={!showFront}
            draggable={false}
          />
        )}
        <img
          className="card-face card-back"
          src={cardImage(null, game)}
          alt={showFront || decorative ? '' : 'Carta boca abajo'}
          aria-hidden={!!showFront}
          draggable={false}
        />
      </div>
      {children}
    </div>
  )
}
