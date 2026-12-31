/** Showing cards of my hand to one player only (Espía, Asaltar). See docs/architecture.md, §33. */
import { useId, useState, type ReactNode } from 'react'
import type { CardId, PlayerId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { PlayerSummary, VisibleCard } from '../shared/view'
import { CardRow } from './CardRow'
import { useModal } from './useModal'

interface Props {
  /** My hand. */
  cards: VisibleCard[]
  /** Who I can show it to. */
  players: PlayerSummary[]
  send: (action: ClientAction) => void
  onClose: () => void
  /** Overlays that must appear above the modal. */
  children?: ReactNode
}

export function ShowHandDialog({ cards, players, send, onClose, children }: Props) {
  const ref = useModal()
  const titleId = useId()
  // Both start with the usual answer, but only when the dialog opens. If I'm dealt a card or
  // someone leaves meanwhile, I must not show something, or to someone, I didn't choose.
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<CardId>>(() => new Set(cards.map((c) => c.id)))
  const [playerId, setPlayerId] = useState<PlayerId | undefined>(players.length === 1 ? players[0].id : undefined)
  const to = players.find((p) => p.id === playerId)
  const cardIds = cards.map((c) => c.id).filter((id) => selectedIds.has(id))

  function toggle(id: CardId) {
    const next = new Set(selectedIds)
    if (!next.delete(id)) next.add(id)
    setSelectedIds(next)
  }

  function confirm() {
    if (!to) return
    send({ type: 'showHand', to: to.id, cardIds })
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog show-dialog choose-cards"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Mostrar mi mano</h2>
        </header>
        <fieldset className="show-players">
          <legend>¿A quién?</legend>
          {players.map((p) => (
            <label key={p.id} data-seat={p.seat}>
              <input type="radio" name="show-to" checked={p.id === to?.id} onChange={() => setPlayerId(p.id)} />
              <span className="seat-dot" />
              {p.name}
            </label>
          ))}
        </fieldset>
        <div className="search-cards">
          <p>Elegí las cartas a mostrar</p>
          <CardRow cards={cards} isSelected={(id) => selectedIds.has(id)} onSelect={toggle} />
        </div>
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cancelar</button>
          <button className="primary" disabled={!to || cardIds.length === 0} onClick={confirm}>
            Mostrar {cardIds.length} {cardIds.length === 1 ? 'carta' : 'cartas'}
          </button>
        </footer>
      </div>
      {children}
    </dialog>
  )
}
