/** The shared table: a drop target, holding cards that can be dragged around. */
import { pointerIntersection } from '@dnd-kit/collision'
import { useDraggable, useDroppable } from '@dnd-kit/react'
import { useEffect, useRef, type CSSProperties, type Ref } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId, PlayerId } from '../shared/game'
import { AREA_SIZE, areaOnScreen, seenFrom } from '../shared/seats'
import type { PlayerSummary, TableCardView } from '../shared/view'
import { Card } from './Card'
import { Counter, describeCounter } from './Counter'
import { LifeGems, describeLifeGems } from './LifeGems'
import { TABLE_ID, pointerSensors, type DragSource } from './dnd'
import type { Background } from './useBackground'

interface Props {
  ref: Ref<HTMLElement>
  cards: TableCardView[]
  background: Background
  players: PlayerSummary[]
  /** Whose turn it is. */
  current?: PlayerId
  me: PlayerId
  /** Mine: it decides which side I see the table from. */
  seat: number
  /** Already where I dropped it, so it must not glide there from its old place. */
  justDroppedId?: CardId
  selectedId?: CardId
  onSelect: (id: CardId) => void
  onFlip: (id: CardId) => void
  onHover: (id: CardId | null) => void
  /** The card that should take the focus as soon as it can. */
  focusId?: CardId
  onFocused: () => void
}

export function Table({ ref, cards, background, players, current, me, seat, justDroppedId, selectedId, onSelect, onFlip, onHover, focusId, onFocused }: Props) {
  const { ref: dropRef, isDropTarget } = useDroppable({
    id: TABLE_ID,
    // Only the pointer counts. By default an overlapping card would be enough.
    collisionDetector: pointerIntersection,
  })
  return (
    <section
      aria-label="Mesa"
      className={`table${isDropTarget ? ' drop-target' : ''}`}
      data-background={background}
      ref={ref}
    >
      {/* Fills the table. Separate because the section's ref belongs to our parent. */}
      <div className="table-drop-area" ref={dropRef} />
      {players.map((p) => (
        <PlayerArea key={p.id} player={p} isCurrent={p.id === current} isMe={p.id === me} mySeat={seat} />
      ))}
      {cards.map((c) => (
        <TableCard
          key={c.id}
          card={c}
          position={seenFrom(seat, c)}
          justDropped={justDroppedId === c.id}
          selected={selectedId === c.id}
          onSelect={onSelect}
          onFlip={onFlip}
          onHover={onHover}
          takeFocus={focusId === c.id}
          onFocused={onFocused}
        />
      ))}
    </section>
  )
}

/** The color of a player's corner of the table; what it says is in PlayerCorners. Just drawn: it doesn't limit where cards can go. */
function PlayerArea(props: { player: PlayerSummary; isCurrent: boolean; isMe: boolean; mySeat: number }) {
  const { player, isCurrent, isMe, mySeat } = props
  const { x, y: top } = areaOnScreen(mySeat, player.seat)
  return (
    <div
      role="group"
      aria-label={`Zona de ${player.name}${isMe ? ' (yo)' : ''}`}
      data-seat={player.seat}
      className={['player-area', isCurrent ? 'current' : '', player.connected ? '' : 'offline'].filter(Boolean).join(' ')}
      style={{ left: `${x * 100}%`, top: `${top * 100}%`, width: `${AREA_SIZE * 100}%`, height: `${AREA_SIZE * 100}%` }}
    />
  )
}

function TableCard(props: {
  card: TableCardView
  /** On my screen. */
  position: { x: number; y: number }
  justDropped: boolean
  selected: boolean
  onSelect: (id: CardId) => void
  onFlip: (id: CardId) => void
  onHover: (id: CardId | null) => void
  takeFocus: boolean
  onFocused: () => void
}) {
  const { card: c, position, selected, takeFocus, onFocused } = props
  const element = useRef<HTMLDivElement>(null)
  const { ref, isDragSource } = useDraggable<DragSource>({
    id: `table:${c.id}`,
    data: { from: 'table', cardId: c.id },
    sensors: pointerSensors,
  })

  useEffect(() => {
    // Wait for dnd-kit to put the element back in place, which would drop the focus.
    if (!takeFocus || isDragSource) return
    // Don't steal it if I have already moved on to something else.
    if (document.activeElement === document.body) element.current?.focus({ preventScroll: true })
    onFocused()
  }, [takeFocus, isDragSource, onFocused])

  return (
    // A div with role="button" rather than a <button>: buttons have quirky
    // pointer/drag behavior across browsers. Keyboard support is added by hand.
    <div
      ref={(el) => {
        element.current = el
        ref(el)
      }}
      role="button"
      inert={c.provisional} // the server wouldn't recognize its id yet
      tabIndex={0}
      aria-label={c.kind ? CARD_LABELS[c.kind] : 'Carta boca abajo'}
      aria-description={[describeLifeGems(c), describeCounter(c)].filter(Boolean).join(', ') || undefined}
      aria-pressed={selected}
      data-card-id={c.id}
      data-zoom-face={c.kind ?? 'back'}
      className={`table-card${props.justDropped ? ' just-dropped' : ''}`}
      style={{ '--x': `${position.x * 100}%`, '--y': `${position.y * 100}%` } as CSSProperties}
      onClick={() => props.onSelect(c.id)}
      onDoubleClick={() => props.onFlip(c.id)}
      onPointerEnter={() => props.onHover(c.id)}
      onPointerLeave={() => props.onHover(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          props.onSelect(c.id)
        }
      }}
    >
      <Card kind={c.kind} faceUp={c.faceUp} rotation={c.rotation} selected={selected}>
        <LifeGems card={c} />
        <Counter card={c} />
      </Card>
    </div>
  )
}
