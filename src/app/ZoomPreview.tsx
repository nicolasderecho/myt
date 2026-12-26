import { CARD_LABELS, cardImage } from '../shared/cards'
import type { Zoom } from './useCardZoom'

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
