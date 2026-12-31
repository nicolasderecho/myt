/** The rings of a player (expansion). See docs/architecture.md, §45. */
import { useId } from 'react'
import { RING_LABELS, ringImage, type Ring } from '../shared/rings'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'

interface Props {
  rings: Ring[]
  /** Null if they are mine. */
  owner: string | null
}

const titleOf = (owner: string | null) => (owner === null ? 'Mis anillos' : `Anillos de ${owner}`)

/** In the corner of the player. One button for both: each icon alone is too small for a finger. */
export function RingsButton({ rings, owner, onClick }: Props & { onClick: () => void }) {
  return (
    <button
      className="corner-rings"
      aria-label={`${titleOf(owner)}: ${rings.map((r) => RING_LABELS[r.kind]).join(' y ')}`}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {rings.map(({ kind }) => (
        <img key={kind} src={ringImage(kind, 'icon')} alt="" draggable={false} />
      ))}
    </button>
  )
}

/** Large enough to read what they do. */
export function RingsDialog({ rings, owner, onClose }: Props & { onClose: () => void }) {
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
          {rings.map(({ kind }) => (
            <li key={kind}>
              <img src={ringImage(kind, 'large')} alt={RING_LABELS[kind]} draggable={false} />
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}
