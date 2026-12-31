import { useId } from 'react'
import { useModal } from './useModal'

interface Props {
  /** Null if it's me. */
  name: string | null
  onPlayAgain: () => void
  onClose: () => void
}

/** Tells everybody who won. Closing it leaves the table as it was, to look at it. */
export function WinnerDialog({ name, onPlayAgain, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()

  return (
    <dialog
      ref={ref}
      className="search-dialog winner-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <img src="/tokens/beer.svg" alt="" />
        <h2 id={titleId}>{name === null ? '¡Ganaste la cerveza!' : `¡${name} ganó la cerveza!`}</h2>
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cerrar</button>
          <button className="primary" onClick={onPlayAgain}>
            Jugar otra vez
          </button>
        </footer>
      </div>
    </dialog>
  )
}
