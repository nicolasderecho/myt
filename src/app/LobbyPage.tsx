import { useState } from 'react'
import type { NewRoom } from '../shared/protocol'
import { MAX_PLAYERS } from '../shared/seats'
import { ServerProblem, type LobbyApi } from './api'
import type { Identity } from './identity'
import { NameDialog } from './NameDialog'
import { NewRoomDialog } from './NewRoomDialog'
import { OutageNotice } from './OutageNotice'
import { useRooms } from './useRooms'

interface Props {
  me: Identity
  api: LobbyApi
  onJoin: (roomId: string) => void
  onRename: (name: string) => void
  /** Wait before loading the rooms the first time. */
  loadDelayMs?: number
}

/** Landing page: host a new game or join an open one. */
export function LobbyPage({ me, api, onJoin, onRename, loadDelayMs = 0 }: Props) {
  const { rooms, failed, problem, loading, secondsLeft, refresh } = useRooms(api, loadDelayMs)
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [createProblem, setCreateProblem] = useState<ServerProblem | null>(null)
  const currentProblem = createProblem ?? problem

  async function create(room: NewRoom) {
    try {
      onJoin(await api.createRoom(room))
    } catch (error) {
      if (error instanceof ServerProblem) setCreateProblem(error)
      throw error // the dialog stays open, with what was written
    }
  }

  return (
    <main className="lobby">
      <header className="lobby-header">
        <h1>MyT</h1>
        <p>
          Jugando como{' '}
          <button
            className="lobby-name"
            aria-label={`Editar mi nombre (${me.name})`}
            title="Editar mi nombre"
            onClick={() => setRenaming(true)}
          >
            {me.name} <span aria-hidden="true">✎</span>
          </button>
        </p>
      </header>
      {renaming && <NameDialog name={me.name} onRename={onRename} onClose={() => setRenaming(false)} />}

      <button className="primary big" onClick={() => setCreating(true)}>
        Crear partida
      </button>
      {creating && (
        <NewRoomDialog
          hostName={me.name}
          onCreate={create}
          onClose={() => setCreating(false)}
        />
      )}

      {currentProblem && (
        <OutageNotice
          problem={currentProblem}
          onRetry={() => {
            setCreateProblem(null)
            refresh()
          }}
        />
      )}

      <section aria-labelledby="rooms-title" className="rooms">
        <div className="rooms-header">
          <h2 id="rooms-title">Partidas disponibles</h2>
          <button onClick={refresh} disabled={loading || secondsLeft > 0}>
            {loading ? 'Actualizando…' : secondsLeft > 0 ? `Actualizar (${secondsLeft} s)` : 'Actualizar'}
          </button>
        </div>
        {failed && <p role="alert">No se pudo cargar la lista de partidas</p>}
        {rooms === null && !failed && <p>Cargando…</p>}
        {rooms?.length === 0 && <p>No hay partidas abiertas todavía.</p>}
        <ul>
          {rooms?.map((room) => (
            <li key={room.id} className="room">
              <span className="room-name">{room.name}</span>
              <span className="room-players">
                {room.players}/{MAX_PLAYERS} jugadores
                {room.game === 'expansion' && <span className="room-game">Expansión</span>}
              </span>
              {/* Just a courtesy: the room itself decides who gets in. */}
              <button onClick={() => onJoin(room.id)} disabled={room.players >= MAX_PLAYERS}>
                {room.players >= MAX_PLAYERS ? 'Llena' : 'Unirse'}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
