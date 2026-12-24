/**
 * The game screen. A *presentational* component: it receives the player's
 * view and a `send` function, and owns only UI state (selection, drag).
 * That makes it easy to test without any network.
 */
import { useRef, useState, type PointerEvent } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { PlayerView, VisibleCard } from '../shared/view'
import { Card } from './Card'
import { CountAction } from './CountAction'
import { useCardZoom } from './useCardZoom'
import { ZoomPreview } from './ZoomPreview'

type Selection = { zone: 'hand' | 'table' | 'discard'; id: CardId } | null
type Drag = { id: CardId; x: number; y: number; moved: boolean; startX: number; startY: number }

interface Props {
  view: PlayerView
  send: (action: ClientAction) => void
  onLeave: () => void
}

/** Pixels the pointer must travel before a press becomes a drag (not a click). */
const DRAG_THRESHOLD = 5

export function GameTable({ view, send, onLeave }: Props) {
  const [selected, setSelected] = useState<Selection>(null)
  const [showDiscard, setShowDiscard] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  const { zoom, onPointerOver, onPointerLeave } = useCardZoom()

  // Drop the selection if the card left the zone we selected it in.
  const selectedCard = findSelected(view, selected)
  const sel = selectedCard ? selected : null

  const toggle = (zone: NonNullable<Selection>['zone'], id: CardId) =>
    setSelected((s) => (s?.zone === zone && s.id === id ? null : { zone, id }))

  function act(action: ClientAction) {
    send(action)
    setSelected(null)
  }

  /** Spread newly played cards out a bit so they don't stack exactly. */
  function nextPlayPosition() {
    const n = view.table.length % 6
    return { x: 0.2 + n * 0.12, y: 0.55 }
  }

  // --- Dragging table cards with Pointer Events (mouse + touch + pen) ---
  function onCardPointerDown(e: PointerEvent, id: CardId, x: number, y: number) {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDrag({ id, x, y, moved: false, startX: e.clientX, startY: e.clientY })
  }
  function onCardPointerMove(e: PointerEvent) {
    if (!drag || !tableRef.current) return
    const far = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_THRESHOLD
    if (!drag.moved && !far) return
    const pos = pointerToTablePosition(e.clientX, e.clientY, tableRef.current.getBoundingClientRect())
    setDrag({ ...drag, ...pos, moved: true })
  }
  function onCardPointerUp(id: CardId) {
    if (drag?.moved) send({ type: 'move', cardId: id, x: drag.x, y: drag.y })
    else toggle('table', id)
    setDrag(null)
  }

  const discardTop = view.discard.at(-1)

  return (
    <div className="game" onPointerOver={onPointerOver} onPointerLeave={onPointerLeave}>
      <ZoomPreview zoom={zoom} />
      <header className="players">
        <button onClick={onLeave} className="leave">
          ← Salir
        </button>
        <ul>
          {view.players.map((p) => (
            <li
              key={p.id}
              className={['player', p.id === view.me ? 'me' : '', p.connected ? '' : 'offline']
                .filter(Boolean)
                .join(' ')}
            >
              <span className="player-name">{p.name}</span>
              <span className="player-count">{p.handCount} cartas</span>
            </li>
          ))}
        </ul>
      </header>

      <div className="board">
        <div className="table-wrap">
        <section aria-label="Mesa" className="table" ref={tableRef}>
          {view.table.map((c) => {
            const pos = drag?.id === c.id && drag.moved ? drag : c
            return (
              // A div with role="button" rather than a <button>: it also hosts
              // pointer-drag handlers, and buttons have quirky pointer/drag
              // behavior across browsers. Keyboard support is added by hand.
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                aria-label={c.kind ? CARD_LABELS[c.kind] : 'Carta boca abajo'}
                aria-pressed={sel?.zone === 'table' && sel.id === c.id}
                data-zoom-kind={c.faceUp ? c.kind : undefined}
                className={`table-card${drag?.id === c.id && drag.moved ? ' dragging' : ''}`}
                style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
                onPointerDown={(e) => onCardPointerDown(e, c.id, c.x, c.y)}
                onPointerMove={onCardPointerMove}
                onPointerUp={() => onCardPointerUp(c.id)}
                onPointerCancel={() => setDrag(null)}
                onDoubleClick={() => send({ type: 'flip', cardId: c.id })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    toggle('table', c.id)
                  }
                }}
              >
                <Card
                  kind={c.kind}
                  faceUp={c.faceUp}
                  rotated={c.rotated}
                  selected={sel?.zone === 'table' && sel.id === c.id}
                />
              </div>
            )
          })}
        </section>
        {/* Floats over the bottom of the table so selecting a card never
            shifts the layout. */}
        {sel && selectedCard && (
          <ActionBar
            selection={sel}
            label={selectedCard.kind ? CARD_LABELS[selectedCard.kind] : 'Carta boca abajo'}
            act={act}
            playAt={nextPlayPosition()}
          />
        )}
        </div>

        <aside className="piles">
          <button
            className="pile"
            aria-label={`Mazo (${view.deckCount})`}
            onClick={() => send({ type: 'draw', count: 1 })}
            disabled={view.deckCount === 0}
            title="Robar una carta"
          >
            {view.deckCount > 0 ? <Card faceUp={false} decorative /> : <div className="pile-empty" />}
            <span className="pile-label">Mazo ({view.deckCount})</span>
          </button>

          <button
            className="pile"
            aria-label={`Descarte (${view.discard.length})`}
            onClick={() => setShowDiscard((v) => !v)}
            title="Ver el descarte"
          >
            {discardTop ? <Card kind={discardTop.kind} faceUp decorative /> : <div className="pile-empty" />}
            <span className="pile-label">Descarte ({view.discard.length})</span>
          </button>

          <div className="deck-controls">
            <button onClick={() => send({ type: 'shuffle' })}>Barajar</button>
            <CountAction
              label="Cartas a robar"
              action="Robar"
              initial={1}
              max={Math.max(1, view.deckCount)}
              disabled={view.deckCount === 0}
              onSubmit={(count) => send({ type: 'draw', count })}
            />
            <CountAction
              label="Cartas por jugador"
              action="Repartir"
              initial={3}
              disabled={view.deckCount === 0}
              onSubmit={(count) => send({ type: 'deal', count })}
            />
            <p className="hint">Alt + pasar el mouse: ampliar carta</p>
            <button
              className="danger"
              onClick={() => confirm('¿Juntar todas las cartas y barajar?') && send({ type: 'reset' })}
            >
              Reiniciar
            </button>
          </div>
        </aside>
      </div>

      {showDiscard && view.discard.length > 0 && (
        <section aria-label="Pila de descarte" className="discard-viewer">
          <CardRow cards={view.discard} zone="discard" selected={sel} onSelect={toggle} />
        </section>
      )}

      <section aria-label="Mi mano" className="hand">
        <CardRow cards={view.hand} zone="hand" selected={sel} onSelect={toggle} />
      </section>
    </div>
  )
}

function CardRow(props: {
  cards: VisibleCard[]
  zone: 'hand' | 'discard'
  selected: Selection
  onSelect: (zone: 'hand' | 'discard', id: CardId) => void
}) {
  return (
    <ul className="card-row">
      {props.cards.map((c) => (
        <li key={c.id}>
          <button
            className="card-button"
            aria-pressed={props.selected?.zone === props.zone && props.selected.id === c.id}
            onClick={() => props.onSelect(props.zone, c.id)}
          >
            <Card
              kind={c.kind}
              faceUp
              selected={props.selected?.zone === props.zone && props.selected.id === c.id}
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

function ActionBar(props: {
  selection: NonNullable<Selection>
  label: string
  act: (a: ClientAction) => void
  playAt: { x: number; y: number }
}) {
  const { selection, act, playAt } = props
  const cardId = selection.id
  return (
    <div className="action-bar" role="toolbar" aria-label={`Acciones: ${props.label}`}>
      <strong>{props.label}</strong>
      {selection.zone === 'hand' && (
        <>
          <button onClick={() => act({ type: 'play', cardId, ...playAt, faceUp: true })}>
            Jugar boca arriba
          </button>
          <button onClick={() => act({ type: 'play', cardId, ...playAt, faceUp: false })}>
            Jugar boca abajo
          </button>
          <button onClick={() => act({ type: 'discard', cardId })}>Descartar</button>
        </>
      )}
      {selection.zone === 'table' && (
        <>
          <button onClick={() => act({ type: 'flip', cardId })}>Voltear</button>
          <button onClick={() => act({ type: 'rotate', cardId })}>Girar</button>
          <button onClick={() => act({ type: 'takeToHand', cardId })}>A mi mano</button>
          <button onClick={() => act({ type: 'discard', cardId })}>Descartar</button>
        </>
      )}
      {selection.zone === 'discard' && (
        <button onClick={() => act({ type: 'takeToHand', cardId })}>A mi mano</button>
      )}
      <button onClick={() => act({ type: 'returnToDeck', cardId, position: 'top' })}>
        Arriba del mazo
      </button>
      <button onClick={() => act({ type: 'returnToDeck', cardId, position: 'bottom' })}>
        Abajo del mazo
      </button>
    </div>
  )
}

function findSelected(view: PlayerView, s: Selection) {
  if (!s) return null
  if (s.zone === 'hand') return view.hand.find((c) => c.id === s.id) ?? null
  if (s.zone === 'discard') return view.discard.find((c) => c.id === s.id) ?? null
  return view.table.find((c) => c.id === s.id) ?? null
}

/** Screen pixels → normalized (0..1) table coordinates, clamped to the table. */
export function pointerToTablePosition(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
) {
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  return {
    x: clamp((clientX - rect.left) / rect.width),
    y: clamp((clientY - rect.top) / rect.height),
  }
}
