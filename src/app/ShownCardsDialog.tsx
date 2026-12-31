/** The cards another player is showing me. I can keep one (Asaltar). See docs/architecture.md, §33. */
import { useId, useState, type ReactNode } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId, PlayerId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { VisibleCard } from '../shared/view'
import { CardRow } from './CardRow'
import { useModal } from './useModal'

interface Props {
  owner: { id: PlayerId; name: string }
  cards: VisibleCard[]
  send: (action: ClientAction) => void
  /** Overlays that must appear above the modal. */
  children?: ReactNode
}

export function ShownCardsDialog({ owner, cards, send, children }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [selectedId, setSelectedId] = useState<CardId>()
  // Derived, so the selection disappears if the owner plays that card.
  const selected = cards.find((c) => c.id === selectedId)

  return (
    // A click outside doesn't close it: the owner would have to show the cards again.
    <dialog
      ref={ref}
      className="search-dialog show-dialog"
      aria-labelledby={titleId}
      onClose={() => send({ type: 'stopShowing', owner: owner.id })}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>
            Cartas de {owner.name} ({cards.length})
          </h2>
        </header>
        <div className="search-cards">
          <CardRow
            cards={cards}
            isSelected={(id) => id === selectedId}
            onSelect={(id) => setSelectedId(id === selectedId ? undefined : id)}
          />
        </div>
        {selected && (
          <div className="search-actions" role="toolbar" aria-label={`Acciones: ${CARD_LABELS[selected.kind]}`}>
            <strong>{CARD_LABELS[selected.kind]}</strong>
            {/* `send` ends the showing in my view at once (predict.ts), which removes this dialog. */}
            <button onClick={() => send({ type: 'takeShown', cardId: selected.id })}>Quedármela</button>
          </div>
        )}
        <footer className="dialog-footer">
          <button className="primary" onClick={() => ref.current?.close()}>
            Listo
          </button>
        </footer>
      </div>
      {children}
    </dialog>
  )
}
