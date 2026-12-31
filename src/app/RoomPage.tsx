import { useEffect } from 'react'
import { MAX_PLAYERS } from '../shared/seats'
import { GameContext } from './GameContext'
import { GameTable } from './GameTable'
import type { Identity } from './identity'
import { useRoom } from './useRoom'

/** Container: wires the network hook to the presentational GameTable. */
export function RoomPage({ roomId, me, onRename, onLeave }: {
  roomId: string
  me: Identity
  /** Remembers my new name for later. */
  onRename: (name: string) => void
  onLeave: () => void
}) {
  const { view, status, error, send } = useRoom(roomId, me)

  // The server confirmed that I gave up my seat, here or in another tab.
  useEffect(() => {
    if (status === 'left') onLeave()
  }, [status, onLeave])

  /** Without a connection the server can't be told, so I leave but my seat stays mine. */
  const leave = () => (status === 'open' ? send({ type: 'giveUpSeat' }) : onLeave())

  function rename(name: string) {
    onRename(name)
    send({ type: 'rename', name })
  }

  if (status === 'full') {
    return (
      <main className="room-full">
        <h1>La sala está llena</h1>
        <p>Ya hay {MAX_PLAYERS} jugadores en esta partida.</p>
        <button className="primary" onClick={onLeave}>
          Volver al inicio
        </button>
      </main>
    )
  }

  if (!view) {
    return <main className="loading">{status === 'closed' ? 'Reconectando…' : 'Conectando…'}</main>
  }

  return (
    <>
      {status !== 'open' && <div className="banner">Reconectando…</div>}
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      <GameContext value={view.game ?? 'base'}>
        <GameTable view={view} send={send} onLeave={leave} onRename={rename} />
      </GameContext>
    </>
  )
}
