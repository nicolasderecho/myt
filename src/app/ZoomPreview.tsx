import { CARD_LABELS, cardImage } from '../shared/cards'
import type { Zoom } from './useCardZoom'

/** Large card overlay. `pointer-events: none` so it never steals hover/clicks. */
export function ZoomPreview({ zoom }: { zoom: Zoom | null }) {
  if (!zoom) return null
  return (
    <img
      className={`zoom-preview ${zoom.side}`}
      src={cardImage(zoom.kind, 'large')}
      alt={`${CARD_LABELS[zoom.kind]} (ampliada)`}
      draggable={false}
    />
  )
}
