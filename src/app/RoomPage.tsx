import { useEffect } from 'react'
import { MAX_PLAYERS } from '../shared/seats'
import { ErrorNotice } from './ErrorNotice'
import { GameContext } from './GameContext'
import { GameTable } from './GameTable'
import type { Identity } from './identity'
import { OutageNotice } from './OutageNotice'
import { useRoom } from './useRoom'

/** Container: wires the network hook to the presentational GameTable. */
export function RoomPage({ roomId, me, onRename, onLeave }: {
  roomId: string
  me: Identity
  /** Remembers my new name for later. */
  onRename: (name: string) => void
  onLeave: () => void
}) {
  const { view, status, error, closeError, problem, chat, log, send, sendChat, retry } = useRoom(roomId, me)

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
    return <Refused title="La sala está llena" text={`Ya hay ${MAX_PLAYERS} jugadores en esta partida.`} onLeave={onLeave} />
  }
  if (status === 'gone') {
    return <Refused title="Esta mesa ya no existe" text="Las mesas se borran cuando pasan varias horas vacías." onLeave={onLeave} />
  }

  const notice = problem && <OutageNotice problem={problem} onRetry={retry} />
  if (!view && notice) {
    return (
      <>
        <Refused title="No se pudo entrar a la mesa" text="La partida sigue guardada." onLeave={onLeave} />
        {notice}
      </>
    )
  }
  if (!view) {
    return <main className="loading">{status === 'closed' ? 'Reconectando…' : 'Conectando…'}</main>
  }

  return (
    <>
      {notice}
      {status !== 'open' && !notice && <div className="banner">Reconectando…</div>}
      {error && <ErrorNotice message={error} onClose={closeError} />}
      <GameContext value={view.game ?? 'base'}>
        <GameTable view={view} send={send} onLeave={leave} onRename={rename} chat={{ messages: chat, log, send: sendChat }} />
      </GameContext>
    </>
  )
}

function Refused({ title, text, onLeave }: { title: string; text: string; onLeave: () => void }) {
  return (
    <main className="room-refused">
      <h1>{title}</h1>
      <p>{text}</p>
      <button className="primary" onClick={onLeave}>
        Volver al inicio
      </button>
    </main>
  )
}
