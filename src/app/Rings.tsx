/** The rings of a player (expansion). See docs/architecture.md, §45. */
import { useId } from 'react'
import { RING_LABELS, hasPower, ringImage, type Ring, type RingKind } from '../shared/rings'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'

interface Props {
  rings: Ring[]
  /** Null if they are mine. */
  owner: string | null
}

const titleOf = (owner: string | null) => (owner === null ? 'Mis anillos' : `Anillos de ${owner}`)

const describe = ({ kind, used }: Ring) => RING_LABELS[kind] + (used ? ' (poder usado)' : '')

/** In the corner of the player. One button for both: each icon alone is too small for a finger. */
export function RingsButton({ rings, owner, onClick }: Props & { onClick: () => void }) {
  return (
    <button
      className="corner-rings"
      aria-label={`${titleOf(owner)}: ${rings.map(describe).join(' y ')}`}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {rings.map(({ kind, used }) => (
        // The key makes it a new element, which plays the CSS animation, so everybody notices a change.
        <img
          key={`${kind}${used ? '-used' : ''}`}
          className={used && 'used'}
          src={ringImage(kind, 'icon')}
          alt=""
          draggable={false}
        />
      ))}
    </button>
  )
}

/** Where I have a ring less. It is here, and not next to the orb and the gem, because it is rarely needed. */
export const EmptyRing = ({ onClick }: { onClick: () => void }) => (
  <button className="corner-rings" aria-label="Tomar un anillo al azar" title="Tomar un anillo al azar" onClick={onClick}>
    <img className="empty" src="/rings/icons/empty.webp" alt="" draggable={false} />
  </button>
)

interface DialogProps extends Props {
  onClose: () => void
  onUse: (ring: RingKind, used: boolean) => void
  onSwap: (ring: RingKind) => void
  onDiscard: (ring: RingKind) => void
}

/** Large enough to read what they do. Under mine, what I can do with them. */
export function RingsDialog({ rings, owner, onClose, onUse, onSwap, onDiscard }: DialogProps) {
  const ref = useModal()
  const titleId = useId()
  return (
    <dialog
      ref={ref}
      className="search-dialog rings-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>{titleOf(owner)}</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <ul className="rings-large">
          {rings.map(({ kind, used }) => (
            <li key={kind}>
              {/* Not greyed out: what is always on still works. */}
              <img src={ringImage(kind, 'large')} alt={RING_LABELS[kind]} draggable={false} />
              {used && <span className="ring-used">Poder usado</span>}
              {owner === null && (
                <div className="ring-actions">
                  {hasPower(kind) && (
                    <button className={used ? undefined : 'primary'} onClick={() => onUse(kind, !used)}>
                      {used ? 'Marcar como no usado' : 'Usar poder'}
                    </button>
                  )}
                  <button onClick={() => onSwap(kind)}>Cambiar por otro</button>
                  <button onClick={() => onDiscard(kind)}>Descartar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}
