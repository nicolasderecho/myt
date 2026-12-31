import { useId, useState } from 'react'
import type { PlayerId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { PlayerSummary } from '../shared/view'
import { useModal } from './useModal'

interface Props {
  /** Who is here, and can be the first. */
  players: PlayerSummary[]
  /** There is something to lose: it says so. */
  inProgress: boolean
  send: (action: ClientAction) => void
  onClose: () => void
}

/** Who plays first, and which way the turns go. */
export function StartDialog({ players, inProgress, send, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [chosenId, setChosenId] = useState<PlayerId | null>(null)
  const [clockwise, setClockwise] = useState(true)
  // They can leave while I choose the direction.
  const first = players.find((p) => p.id === chosenId)

  function start() {
    send({ type: 'start', clockwise, ...(first && { first: first.id }) })
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog start-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Iniciar partida</h2>
        </header>
        <div className="start-options">
          {inProgress && <p>Se juntan y se barajan todas las cartas: la partida actual se pierde.</p>}
          <fieldset className="show-players">
            <legend>¿Quién empieza?</legend>
            <label>
              <input type="radio" name="first" checked={!first} onChange={() => setChosenId(null)} />
              Al azar
            </label>
            {players.map((p) => (
              <label key={p.id} data-seat={p.seat}>
                <input type="radio" name="first" checked={p === first} onChange={() => setChosenId(p.id)} />
                <span className="seat-dot" />
                {p.name}
              </label>
            ))}
          </fieldset>
          {players.length > 2 && (
            <fieldset className="show-players">
              <legend>¿En qué sentido?</legend>
              {[true, false].map((value) => (
                <label key={String(value)}>
                  <input
                    type="radio"
                    name="direction"
                    checked={clockwise === value}
                    onChange={() => setClockwise(value)}
                  />
                  <span aria-hidden="true">{value ? '↻' : '↺'}</span>
                  {value ? 'Horario' : 'Antihorario'}
                </label>
              ))}
            </fieldset>
          )}
        </div>
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cancelar</button>
          <button className="primary" onClick={start}>
            Iniciar
          </button>
        </footer>
      </div>
    </dialog>
  )
}
