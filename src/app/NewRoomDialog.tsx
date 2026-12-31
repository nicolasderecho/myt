import { useId, useState, type FormEvent } from 'react'
import type { GameId } from '../shared/cards'
import { defaultRoomName } from '../shared/lobby'
import { MAX_ROOM_NAME_LENGTH, type NewRoom } from '../shared/protocol'
import { useModal } from './useModal'

const GAME_OPTIONS: { game: GameId; label: string }[] = [
  { game: 'base', label: 'Juego base' },
  { game: 'expansion', label: 'Expansión' },
]

interface Props {
  hostName: string
  /** Creates the room and goes there. Rejects if it can't. */
  onCreate: (room: NewRoom) => Promise<void>
  onClose: () => void
}

export function NewRoomDialog({ hostName, onCreate, onClose }: Props) {
  const ref = useModal()
  const [titleId, nameId, hintId] = [useId(), useId(), useId()]
  const [name, setName] = useState('')
  const [game, setGame] = useState<GameId>('base')
  const [isPrivate, setIsPrivate] = useState(false)
  const [status, setStatus] = useState<'editing' | 'creating' | 'failed'>('editing')

  async function create(e: FormEvent) {
    e.preventDefault() // no page load
    if (status === 'creating') return
    setStatus('creating')
    const roomName = isPrivate ? '' : name.trim()
    try {
      await onCreate({ hostName, game, isPrivate, ...(roomName && { roomName }) })
    } catch {
      setStatus('failed')
    }
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog new-room-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <form className="search-content" onSubmit={create}>
        <header>
          <h2 id={titleId}>Crear partida</h2>
        </header>
        <div className="new-room-options">
          <div className="name-field">
            <label htmlFor={nameId}>Nombre de la mesa</label>
            <input
              id={nameId}
              value={name}
              placeholder={defaultRoomName(hostName)}
              maxLength={MAX_ROOM_NAME_LENGTH}
              autoComplete="off"
              enterKeyHint="go"
              disabled={isPrivate} // only the list shows it
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <fieldset className="show-players">
            <legend>Juego</legend>
            {GAME_OPTIONS.map((option) => (
              <label key={option.game}>
                <input
                  type="radio"
                  name="game"
                  checked={game === option.game}
                  onChange={() => setGame(option.game)}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          <div className="show-players">
            <label>
              <input
                type="checkbox"
                checked={isPrivate}
                aria-describedby={hintId}
                onChange={(e) => setIsPrivate(e.target.checked)}
              />
              Mesa privada
            </label>
            <p id={hintId}>No aparece en la lista: solo se entra con el link.</p>
          </div>
          {status === 'failed' && <p role="alert">No se pudo crear la partida</p>}
        </div>
        <footer className="dialog-footer">
          <button type="button" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button className="primary" disabled={status === 'creating'}>
            Crear
          </button>
        </footer>
      </form>
    </dialog>
  )
}
