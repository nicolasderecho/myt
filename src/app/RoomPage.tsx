import { GameTable } from './GameTable'
import type { Identity } from './identity'
import { useRoom } from './useRoom'

/** Container: wires the network hook to the presentational GameTable. */
export function RoomPage({ roomId, me, onLeave }: { roomId: string; me: Identity; onLeave: () => void }) {
  const { view, status, error, send } = useRoom(roomId, me)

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
      <GameTable view={view} send={send} onLeave={onLeave} />
    </>
  )
}
