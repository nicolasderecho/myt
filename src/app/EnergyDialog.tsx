/** The power of the Anillo de Energía: which cards of my hand become instants. See docs/architecture.md, §53. */
import { useId, useState, type ReactNode } from 'react'
import { canBeInstant } from '../shared/cards'
import type { CardId } from '../shared/game'
import { ENERGY_CARDS, RING_LABELS } from '../shared/rings'
import type { VisibleCard } from '../shared/view'
import { CardRow } from './CardRow'
import { useModal } from './useModal'

interface Props {
  /** My hand. */
  cards: VisibleCard[]
  onConfirm: (cardIds: CardId[]) => void
  onClose: () => void
  /** Overlays that must appear above the modal. */
  children?: ReactNode
}

export function EnergyDialog({ cards, onConfirm, onClose, children }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [chosen, setChosen] = useState<readonly CardId[]>([])
  // Somebody can take one from me meanwhile.
  const cardIds = chosen.filter((id) => cards.some((c) => c.id === id))
  const isFull = cardIds.length === ENERGY_CARDS

  function toggle(id: CardId) {
    if (cardIds.includes(id)) setChosen(cardIds.filter((c) => c !== id))
    else if (!isFull) setChosen([...cardIds, id])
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
          <h2 id={titleId}>{RING_LABELS.energia}</h2>
        </header>
        <div className="search-cards">
          <p>
            Elegí hasta {ENERGY_CARDS} cartas: vas a poder usarlas desde la mano como instantáneas. Los demás solo ven cuántas son.
            {!cards.every((c) => canBeInstant(c.kind)) && ' Las amarillas y la Bomba no se pueden elegir.'}
          </p>
          <CardRow
            cards={cards}
            isSelected={(id) => cardIds.includes(id)}
            onSelect={toggle}
            isDisabled={(c) => !canBeInstant(c.kind)}
          />
        </div>
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cancelar</button>
          <button
            className="primary"
            disabled={cardIds.length === 0}
            onClick={() => {
              onConfirm(cardIds)
              ref.current?.close()
            }}
          >
            Usar poder ({cardIds.length} de {ENERGY_CARDS})
          </button>
        </footer>
      </div>
      {children}
    </dialog>
  )
}
