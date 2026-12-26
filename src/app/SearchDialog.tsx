/**
 * Modal showing every card of a pile (deck or discard), to pick some out.
 *
 * Uses the native <dialog>: showModal() gives us the focus trap, Escape to
 * close, the backdrop and inert background for free. Every way of closing
 * goes through its `close` event, so `onClose` is called exactly once.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { VisibleCard } from '../shared/view'
import { CardRow } from './CardRow'

interface Props {
  pile: 'deck' | 'discard'
  cards: VisibleCard[]
  send: (action: ClientAction) => void
  onClose: () => void
  /** Where "Jugar en la mesa" puts a card. Without it, the button isn't offered. */
  playAt?: { x: number; y: number }
  /** Overlays that must appear above the modal (the browser puts it over everything outside). */
  children?: ReactNode
}

export function SearchDialog({ pile, cards, send, onClose, playAt, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [selectedId, setSelectedId] = useState<CardId>()
  // Derived, so the selection disappears if anyone takes the card away.
  const selected = cards.find((c) => c.id === selectedId)

  useEffect(() => {
    // The guard matters in StrictMode, which runs effects twice in development.
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  function act(action: ClientAction) {
    send(action)
    setSelectedId(undefined)
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      // The content fills the dialog, so a click on the dialog itself is on the backdrop.
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>
            {pile === 'deck' ? 'Mazo' : 'Descarte'} ({cards.length})
          </h2>
          <button onClick={() => ref.current?.close()}>Cerrar</button>
        </header>
        <div className="search-cards">
          {cards.length > 0 ? (
            <CardRow
              cards={cards}
              selectedId={selected?.id}
              onSelect={(id) => setSelectedId(id === selectedId ? undefined : id)}
            />
          ) : (
            <p>No hay cartas.</p>
          )}
        </div>
        {selected && (
          <div className="search-actions" role="toolbar" aria-label={`Acciones: ${CARD_LABELS[selected.kind]}`}>
            <strong>{CARD_LABELS[selected.kind]}</strong>
            <button onClick={() => act({ type: 'takeToHand', cardId: selected.id })}>A mi mano</button>
            {playAt && (
              <button onClick={() => act({ type: 'play', cardId: selected.id, ...playAt, faceUp: true })}>
                Jugar en la mesa
              </button>
            )}
            {pile === 'deck' && (
              <button onClick={() => act({ type: 'discard', cardId: selected.id })}>Descartar</button>
            )}
            <button onClick={() => act({ type: 'returnToDeck', cardId: selected.id, position: 'top' })}>
              Arriba del mazo
            </button>
            <button onClick={() => act({ type: 'returnToDeck', cardId: selected.id, position: 'bottom' })}>
              Abajo del mazo
            </button>
          </div>
        )}
      </div>
      {children}
    </dialog>
  )
}
