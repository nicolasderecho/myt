/**
 * Modal showing every card of a pile (deck or discard), to pick some out.
 *
 * Uses the native <dialog>: showModal() gives us the focus trap, Escape to
 * close, the backdrop and inert background for free. Every way of closing
 * goes through its `close` event, so `onClose` is called exactly once.
 */
import { useId, useState, type ReactNode } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { VisibleCard } from '../shared/view'
import { CardRow } from './CardRow'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'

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
  const ref = useModal()
  const titleId = useId()
  const [selectedId, setSelectedId] = useState<CardId>()
  // Derived, so the selection disappears if anyone takes the card away.
  const selected = cards.find((c) => c.id === selectedId)

  function act(action: ClientAction, closes = false) {
    send(action)
    setSelectedId(undefined)
    if (closes) ref.current?.close()
  }

  const actions: { label: string; action: (cardId: CardId) => ClientAction; closes?: boolean }[] = [
    // From the discard pile a card lets you take just one (Libros). From the deck you may want several.
    { label: 'A mi mano', action: (cardId) => ({ type: 'takeToHand', cardId }), closes: pile === 'discard' },
    ...(playAt
      ? [{ label: 'Jugar en la mesa', action: (cardId: CardId) => ({ type: 'play', cardId, ...playAt, faceUp: true }) as const }]
      : []),
    ...(pile === 'deck' ? [{ label: 'Descartar', action: (cardId: CardId) => ({ type: 'discard', cardId }) as const }] : []),
    { label: 'Arriba del mazo', action: (cardId) => ({ type: 'returnToDeck', cardId, position: 'top' }) },
    { label: 'Abajo del mazo', action: (cardId) => ({ type: 'returnToDeck', cardId, position: 'bottom' }) },
  ]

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
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div className="search-cards">
          {cards.length > 0 ? (
            <CardRow
              cards={cards}
              isSelected={(id) => id === selectedId}
              onSelect={(id) => setSelectedId(id === selectedId ? undefined : id)}
            />
          ) : (
            <p>No hay cartas.</p>
          )}
        </div>
        {/* Always there, so that everybody sees what can be done before choosing a card. */}
        {cards.length > 0 && (
          <div className="search-actions" role="toolbar" aria-label="Acciones">
            <strong>{selected ? CARD_LABELS[selected.kind] : 'Elegí una carta'}</strong>
            {actions.map(({ label, action, closes }) => (
              <button key={label} disabled={!selected} onClick={() => selected && act(action(selected.id), closes)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {children}
    </dialog>
  )
}
