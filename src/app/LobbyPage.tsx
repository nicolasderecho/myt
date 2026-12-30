import { useState } from 'react'
import { MAX_PLAYERS } from '../shared/seats'
import type { LobbyApi } from './api'
import type { Identity } from './identity'
import { NameDialog } from './NameDialog'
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
  const { rooms, failed, loading, secondsLeft, refresh } = useRooms(api, loadDelayMs)
  const [hostFailed, setHostFailed] = useState(false)
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState(false)

  async function host() {
    setCreating(true)
    setHostFailed(false)
    try {
      onJoin(await api.createRoom(me.name))
    } catch {
      setHostFailed(true)
      setCreating(false)
    }
  }

  return (
    <main className="lobby">
      <header className="lobby-header">
        <h1>MyT</h1>
        <p>
          Jugando como <strong>{me.name}</strong>{' '}
          <button aria-label="Cambiar mi nombre" onClick={() => setRenaming(true)}>
            Cambiar
          </button>
        </p>
      </header>
      {renaming && <NameDialog name={me.name} onRename={onRename} onClose={() => setRenaming(false)} />}

      <button className="primary big" onClick={host} disabled={creating}>
        Crear partida
      </button>
      {hostFailed && <p role="alert">No se pudo crear la partida</p>}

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
