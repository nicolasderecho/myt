import { useId, useState } from 'react'
import type { PlayerId } from '../shared/game'
import type { Turn } from '../shared/turns'
import type { PlayerSummary } from '../shared/view'
import { useModal } from './useModal'

interface Props {
  title: string
  question: string
  /** The text of the button. */
  confirm: string
  warning?: string
  /** Who is here, and can have the turn. */
  players: PlayerSummary[]
  /** What it opens with. Without it, somebody at random and clockwise. */
  turn?: Turn
  /** Without a player, somebody at random. */
  onConfirm: (player: PlayerId | undefined, clockwise: boolean) => void
  onClose: () => void
}

/** Whose turn it is, and which way the turns go: to start a game, or in the middle of one. */
export function TurnDialog({ title, question, confirm, warning, players, turn, onConfirm, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [chosenId, setChosenId] = useState<PlayerId | null>(turn?.player ?? null)
  const [clockwise, setClockwise] = useState(turn?.clockwise ?? true)
  // They can leave while I choose the direction.
  const chosen = players.find((p) => p.id === chosenId)

  function accept() {
    onConfirm(chosen?.id, clockwise)
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog turn-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>{title}</h2>
        </header>
        <div className="turn-options">
          {warning && <p>{warning}</p>}
          <fieldset className="show-players">
            <legend>{question}</legend>
            <label>
              <input type="radio" name="player" checked={!chosen} onChange={() => setChosenId(null)} />
              Al azar
            </label>
            {players.map((p) => (
              <label key={p.id} data-seat={p.seat}>
                <input type="radio" name="player" checked={p === chosen} onChange={() => setChosenId(p.id)} />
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
          <button className="primary" onClick={accept}>
            {confirm}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
