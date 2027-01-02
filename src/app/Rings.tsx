/** The rings of a player (expansion). See docs/architecture.md, §45. */
import { useId, useState } from 'react'
import { counterImage } from '../shared/cards'
import { RING_LABELS, counterMax, hasPower, ringImage, shortRingName, type Ring, type RingKind } from '../shared/rings'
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
  counterMax(ring) ? `${ring.counter ?? 0} de ${counterMax(ring)}` : undefined

/** Its name, and what happened to it: for screen readers. */
export function describeRing(ring: Ring) {
  const progress = progressOf(ring)
  const notes = [
    ring.copies && `copia el ${RING_LABELS[ring.copies]}`,
    ring.used && 'poder usado',
    progress && `contador: ${progress}`,
  ].filter(Boolean)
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
      {/* Without `owner`, there is a button that says it. */}
      {owner && ring.copies && <span>Copia el {RING_LABELS[ring.copies]}</span>}
      {ring.used && <span>Poder usado</span>}
      {/* With the buttons to change it, mine already shows it. */}
      {(owner || !isMine) && counterMax(ring) && <span>Contador: {progressOf(ring)}</span>}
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
      {rings.map((ring) => {
        const { kind, copies, used, counter = 0 } = ring
        const max = counterMax(ring)
        return (
          // The key makes it a new element, which plays the CSS animation, so everybody notices a change.
          <span key={`${kind}-${copies}-${used}-${counter}`} className={max === counter ? 'ring-icon ready' : 'ring-icon'}>
            {/* The copied one is what matters during the game. The small one tells it from the real one. */}
            <img className={used && 'used'} src={ringImage(copies ?? kind, 'icon')} alt="" draggable={false} />
            {copies && <img className="ring-copier" src={ringImage(kind, 'icon')} alt="" draggable={false} />}
            {max && <span className="ring-count">{counter}</span>}
          </span>
        )
      })}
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
  /** Whose rings Trucos can copy. */
  others: PlayerSummary[]
  /** Null: none. */
  onCopy: (ring: RingKind | null) => void
  onClose: () => void
  onUse: (ring: RingKind, used: boolean) => void
  /** The power of Energía, which first asks for some cards. Absent if my hand has none to choose. */
  onUseEnergy?: () => void
  onCount: (ring: RingKind, by: 1 | -1) => void
  onSwap: (ring: RingKind) => void
  onDiscard: (ring: RingKind) => void
}

/** Large enough to read what they do. Under mine, what I can do with them. */
export function RingsDialog({ rings, owner, others, onCopy, onClose, onUse, onUseEnergy, onCount, onSwap, onDiscard }: DialogProps) {
  const ref = useModal()
  const titleId = useId()
  /** Another page of the same dialog: a copied ring, large, or those that Trucos can copy. */
  const [page, setPage] = useState<RingKind | 'choose' | null>(null)
  const tricks = rings.find((r) => r.kind === 'trucos')
  // That ring went away, in a new game.
  if (page && (page === 'choose' ? !tricks : page !== tricks?.copies)) setPage(null)
  const copyable = others.flatMap((player) => (player.rings ?? []).map(({ kind }) => ({ kind, player })))

  function copy(ring: RingKind | null) {
    onCopy(ring)
    setPage(null)
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog rings-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      // Escape, and "back" on Android: from another page, only to the rings.
      onCancel={(e) => {
        if (!page) return
        e.preventDefault()
        setPage(null)
      }}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          {page && (
            <button autoFocus className="dialog-close" aria-label="Volver" title="Volver" onClick={() => setPage(null)}>
              ←
            </button>
          )}
          <h2 id={titleId}>{page === 'choose' ? '¿Qué anillo copiar?' : page ? RING_LABELS[page] : titleOf(owner)}</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        {page === 'choose' && (
          <>
            <ul className="ring-list">
              {copyable.map(({ kind, player }) => (
                <li key={kind}>
                  <button
                    aria-label={`${RING_LABELS[kind]}, de ${player.name}`}
                    aria-pressed={kind === tricks?.copies}
                    onClick={() => copy(kind)}
                  >
                    <img src={ringImage(kind, 'icon')} alt="" draggable={false} />
                    <span>{shortRingName(kind)}</span>
                    <span className="ring-owner" data-seat={player.seat}>
                      <span className="seat-dot" />
                      <span className="area-name">{player.name}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {tricks?.copies && (
              <footer className="dialog-footer">
                <button onClick={() => copy(null)}>Ninguno</button>
              </footer>
            )}
          </>
        )}
        {page && page !== 'choose' && (
          <div className="ring-reading">
            <img src={ringImage(page, 'large')} alt={RING_LABELS[page]} draggable={false} />
          </div>
        )}
        {/* Hidden, not removed: it keeps the scroll. */}
        <ul className="rings-large" hidden={page !== null}>
          {rings.map(({ kind, copies, used, counter }) => (
            <li key={kind}>
              {/* Not greyed out: what is always on still works. */}
              <img src={ringImage(kind, 'large')} alt={RING_LABELS[kind]} draggable={false} />
              <RingNotes ring={{ kind, copies, used, counter }} isMine={owner === null} />
              <div className="ring-row">
                {copies && (
                  <button className="ring-copied" onClick={() => setPage(copies)}>
                    Copia el <img src={ringImage(copies, 'icon')} alt="" draggable={false} /> {RING_LABELS[copies]}
                  </button>
                )}
              </div>
              {/* Always the same rows, even if empty, so the buttons of both rings are aligned. */}
              {owner === null && (
                <>
                  <div className="ring-row">
                    {counterMax({ kind, copies }) && (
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
                    {kind === 'trucos' && (
                      <button
                        className={copies ? undefined : 'primary'}
                        disabled={copyable.length === 0}
                        title={copyable.length === 0 ? 'Nadie más tiene anillos' : undefined}
                        onClick={() => setPage('choose')}
                      >
                        {copies ? 'Copiar otro anillo' : 'Copiar un anillo'}
                      </button>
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
