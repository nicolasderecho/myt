import { CARD_LABELS, cardImage, type CardKind } from '../shared/cards'
import type { Zoom } from './useCardZoom'
import { useCloseRequest } from './useCloseRequest'

/** Large card overlay. `pointer-events: none` so it never steals hover/clicks. */
export function ZoomPreview({ zoom }: { zoom: Zoom | null }) {
  if (!zoom) return null
  const kind = zoom.face === 'back' ? null : zoom.face
  return (
    <img
      className={`zoom-preview ${zoom.side}`}
      src={cardImage(kind, 'large')}
      alt={`${kind ? CARD_LABELS[kind] : 'Carta boca abajo'} (ampliada)`}
      draggable={false}
    />
  )
}

/** The same for touch screens: over everything, until a tap anywhere or "back". */
export function TouchZoomPreview({ kind, onClose }: { kind: CardKind; onClose: () => void }) {
  useCloseRequest(onClose)
  return (
    <div
      className="touch-zoom"
      onClick={(e) => {
        e.stopPropagation() // the tap only closes: it must not deselect a card as well
        onClose()
      }}
    >
      <img
        src={cardImage(kind, 'large')}
        // The small image is already loaded: show it until the large one arrives.
        style={{ backgroundImage: `url(${cardImage(kind)})` }}
        alt={`${CARD_LABELS[kind]} (ampliada)`}
        draggable={false}
      />
    </div>
  )
}
