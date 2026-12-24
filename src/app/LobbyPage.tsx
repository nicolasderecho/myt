import { useEffect, useState } from 'react'
import type { RoomSummary } from '../shared/lobby'
import type { LobbyApi } from './api'
import type { Identity } from './identity'

const POLL_MS = 3000

interface Props {
  me: Identity
  api: LobbyApi
  onJoin: (roomId: string) => void
}

/** Landing page: host a new game or join an open one. */
export function LobbyPage({ me, api, onJoin }: Props) {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  // Polling is the simplest thing that works for a lobby list. A push
  // channel (WebSocket) would be the upgrade if this ever needs to be instant.
  useEffect(() => {
    let cancelled = false
    const load = () =>
      api
        .listRooms()
        .then((r) => !cancelled && (setRooms(r), setError(null)))
        .catch(() => !cancelled && setError('No se pudo cargar la lista de partidas'))
    load()
    const timer = setInterval(load, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [api])

  async function host() {
    setCreating(true)
    try {
      onJoin(await api.createRoom(me.name))
    } catch {
      setError('No se pudo crear la partida')
      setCreating(false)
    }
  }

  return (
    <main className="lobby">
      <header className="lobby-header">
        <h1>MyT</h1>
        <p>
          Jugando como <strong>{me.name}</strong>
        </p>
      </header>

      <button className="primary big" onClick={host} disabled={creating}>
        Crear partida
      </button>

      <section aria-labelledby="rooms-title" className="rooms">
        <h2 id="rooms-title">Partidas disponibles</h2>
        {error && <p role="alert">{error}</p>}
        {rooms === null && !error && <p>Cargando…</p>}
        {rooms?.length === 0 && <p>No hay partidas abiertas todavía.</p>}
        <ul>
          {rooms?.map((room) => (
            <li key={room.id} className="room">
              <span className="room-name">{room.name}</span>
              <span className="room-players">
                {room.players} {room.players === 1 ? 'jugador' : 'jugadores'}
              </span>
              <button onClick={() => onJoin(room.id)}>Unirse</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
