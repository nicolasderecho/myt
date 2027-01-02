/** The rings of a player (expansion). See docs/architecture.md, §45. */
import { useId } from 'react'
import { counterImage } from '../shared/cards'
import { RING_COUNTERS, RING_LABELS, hasPower, ringImage, showsCounter, type Ring, type RingKind } from '../shared/rings'
import type { PlayerSummary } from '../shared/view'
import { CloseButton } from './CloseButton'
import { Stepper } from './Stepper'
import { useModal } from './useModal'

interface Props {
  rings: Ring[]
  /** Null if they are mine. */
  owner: string | null
}

const titleOf = (owner: string | null) => (owner === null ? 'Mis anillos' : `Anillos de ${owner}`)

/** "2 de 3", or undefined if there is no counter to show. */
const progressOf = (ring: Ring) =>
  showsCounter(ring) ? `${ring.counter ?? 0} de ${RING_COUNTERS[ring.kind]}` : undefined

/** Its name, and what happened to it: for screen readers. */
export function describeRing(ring: Ring) {
  const progress = progressOf(ring)
  const notes = [ring.used && 'poder usado', progress && `contador: ${progress}`].filter(Boolean)
  return RING_LABELS[ring.kind] + (notes.length > 0 ? ` (${notes.join(', ')})` : '')
}

/** Over the large picture. `owner`: where it isn't clear whose it is. */
export function RingNotes({ ring, owner, isMine }: { ring: Ring; owner?: PlayerSummary; isMine: boolean }) {
  return (
    <div className="ring-notes">
      {owner && (
        <span data-seat={owner.seat}>
          <span className="seat-dot" /> {isMine ? 'Mío' : `De ${owner.name}`}
        </span>
      )}
      {ring.used && <span>Poder usado</span>}
      {/* With the buttons to change it, mine already shows it. */}
      {(owner || !isMine) && showsCounter(ring) && <span>Contador: {progressOf(ring)}</span>}
    </div>
  )
}

/** In the corner of the player. One button for both: each icon alone is too small for a finger. */
export function RingsButton({ rings, owner, onClick }: Props & { onClick: () => void }) {
  return (
    <button
      className="corner-rings"
      aria-label={`${titleOf(owner)}: ${rings.map(describeRing).join(' y ')}`}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {rings.map(({ kind, used, counter = 0 }) => (
        // The key makes it a new element, which plays the CSS animation, so everybody notices a change.
        <span
          key={`${kind}-${used}-${counter}`}
          className={RING_COUNTERS[kind] === counter ? 'ring-icon ready' : 'ring-icon'}
        >
          <img className={used && 'used'} src={ringImage(kind, 'icon')} alt="" draggable={false} />
          {showsCounter({ kind, counter }) && <span className="ring-count">{counter}</span>}
        </span>
      ))}
    </button>
  )
}

/** Where I have a ring less. It is here, and not next to the orb and the gem, because it is rarely needed. */
export const EmptyRing = ({ onClick }: { onClick: () => void }) => (
  <button className="corner-rings" aria-label="Tomar un anillo al azar" title="Tomar un anillo al azar" onClick={onClick}>
    <span className="ring-icon">
      <img className="empty" src="/rings/icons/empty.webp" alt="" draggable={false} />
    </span>
  </button>
)

interface DialogProps extends Props {
  onClose: () => void
  onUse: (ring: RingKind, used: boolean) => void
  /** The power of Energía, which first asks for some cards. Absent if my hand has none to choose. */
  onUseEnergy?: () => void
  onCount: (ring: RingKind, by: 1 | -1) => void
  onSwap: (ring: RingKind) => void
  onDiscard: (ring: RingKind) => void
}

/** Large enough to read what they do. Under mine, what I can do with them. */
export function RingsDialog({ rings, owner, onClose, onUse, onUseEnergy, onCount, onSwap, onDiscard }: DialogProps) {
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
          {rings.map(({ kind, used, counter }) => (
            <li key={kind}>
              {/* Not greyed out: what is always on still works. */}
              <img src={ringImage(kind, 'large')} alt={RING_LABELS[kind]} draggable={false} />
              <RingNotes ring={{ kind, used, counter }} isMine={owner === null} />
              {/* Always the same rows, even if empty, so the buttons of both rings are aligned. */}
              {owner === null && (
                <>
                  <div className="ring-row">
                    {RING_COUNTERS[kind] && (
                      <Stepper
                        image={counterImage({})}
                        count={counter ?? 0}
                        addLabel="Sumar al contador"
                        removeLabel="Restar del contador"
                        onChange={(by) => onCount(kind, by)}
                      />
                    )}
                  </div>
                  <div className="ring-row">
                    {hasPower(kind) && (
                      <PowerButton
                        used={used}
                        onClick={kind === 'energia' && !used ? onUseEnergy : () => onUse(kind, !used)}
                      />
                    )}
                  </div>
                  <div className="ring-row">
                    <button onClick={() => onSwap(kind)}>Cambiar por otro</button>
                    <button onClick={() => onDiscard(kind)}>Descartar</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}

const PowerButton = ({ used, onClick }: { used?: boolean; onClick?: () => void }) => (
  <button
    className={used ? undefined : 'primary'}
    disabled={!onClick}
    title={onClick ? undefined : 'No tenés cartas para elegir en la mano'}
    onClick={onClick}
  >
    {used ? 'Marcar como no usado' : 'Usar poder'}
  </button>
)
