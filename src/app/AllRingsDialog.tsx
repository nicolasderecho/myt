import { useId, useState } from 'react'
import { RING_KINDS, RING_LABELS, ringImage, type RingKind } from '../shared/rings'
import type { PlayerId } from '../shared/game'
import type { PlayerSummary } from '../shared/view'
import { CloseButton } from './CloseButton'
import { RingNotes, describeRing } from './Rings'
import { useModal } from './useModal'

interface Props {
  players: PlayerSummary[]
  me: PlayerId
  onClose: () => void
}

/** "Fuego": in a list of rings, "Anillo de" on each one only takes room. */
const shortName = (kind: RingKind) => RING_LABELS[kind].replace(/^Anillo de (l[ao]s )?/, '')

/** All the rings, also those that nobody has. Only to read: what I can do with mine is in RingsDialog. */
export function AllRingsDialog({ players, me, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [reading, setReading] = useState<RingKind | null>(null)
  /** The one I read last: the focus goes back to it. */
  const [last, setLast] = useState<RingKind | null>(null)

  const ownerOf = (kind: RingKind) => players.find((p) => p.rings?.some((r) => r.kind === kind))
  const ringOf = (kind: RingKind) => ownerOf(kind)?.rings?.find((r) => r.kind === kind) ?? { kind }
  const isMine = (kind: RingKind) => ownerOf(kind)?.id === me

  return (
    <dialog
      ref={ref}
      className="search-dialog all-rings-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      // Escape, and "back" on Android: from a ring, only to the list.
      onCancel={(e) => {
        if (!reading) return
        e.preventDefault()
        setReading(null)
      }}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          {reading && (
            <button autoFocus className="dialog-close" aria-label="Volver" title="Volver" onClick={() => setReading(null)}>
              ←
            </button>
          )}
          <h2 id={titleId}>{reading ? RING_LABELS[reading] : 'Todos los anillos'}</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        {reading ? (
          <div className="ring-reading">
            <img src={ringImage(reading, 'large')} alt={RING_LABELS[reading]} draggable={false} />
            <RingNotes ring={ringOf(reading)} owner={ownerOf(reading)} isMine={isMine(reading)} />
          </div>
        ) : (
          <ul className="ring-list">
            {RING_KINDS.map((kind) => {
              const owner = ownerOf(kind)
              const ring = ringOf(kind)
              const whose = owner && (isMine(kind) ? 'mío' : `de ${owner.name}`)
              return (
                <li key={kind}>
                  <button
                    autoFocus={kind === last}
                    aria-label={[describeRing(ring), whose].filter(Boolean).join(', ')}
                    onClick={() => {
                      setReading(kind)
                      setLast(kind)
                    }}
                  >
                    <img className={ring.used && 'used'} src={ringImage(kind, 'icon')} alt="" draggable={false} />
                    <span>{shortName(kind)}</span>
                    <span className="ring-owner" data-seat={owner?.seat}>
                      {owner && <span className="seat-dot" />}
                      {owner && <span className="area-name">{isMine(kind) ? 'Yo' : owner.name}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </dialog>
  )
}
