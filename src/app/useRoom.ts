/**
 * Connects to a room over WebSocket and exposes the latest server view.
 *
 * Uses partysocket's ReconnectingWebSocket: if the connection drops (Wi-Fi
 * blip, phone sleeping, server redeploy) it reconnects with backoff, and the
 * server re-sends our view on join, so the UI self-heals.
 *
 * The server decides. The client sends intents (actions) and, so that drags feel
 * instant, shows their expected result until the answer arrives (roomState.ts).
 */
import ReconnectingWebSocket from 'partysocket/ws'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ROOM_FULL_CODE, ROOM_GONE_CODE, type ClientAction, type ClientMessage, type ServerMessage } from '../shared/protocol'
import type { Identity } from './identity'
import { currentView, initialRoomState, roomReducer } from './roomState'

export type ConnectionStatus = 'connecting' | 'open' | 'closed' | 'full' | 'gone' | 'left'

/** The server doesn't let me in, and trying again wouldn't help. */
const REFUSALS: Partial<Record<number, ConnectionStatus>> = { [ROOM_FULL_CODE]: 'full', [ROOM_GONE_CODE]: 'gone' }

export function useRoom(roomId: string, me: Identity) {
  const [room, dispatch] = useReducer(roomReducer, initialRoomState)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const lastSeq = useRef(0)
  const socket = useRef<ReconnectingWebSocket | null>(null)

  // Read each time it connects. The server takes my name from the URL, so an old one would undo a
  // rename. As a dependency of the effect below, a rename would cut the connection.
  const name = useRef(me.name)
  useEffect(() => {
    name.current = me.name
  }, [me.name])

  useEffect(() => {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    const url = () => {
      const params = new URLSearchParams({ playerId: me.id, name: name.current })
      return `${protocol}://${location.host}/api/rooms/${roomId}/ws?${params}`
    }
    const ws = new ReconnectingWebSocket(
      url,
      [],
      { shouldReconnectOnClose: (e) => !REFUSALS[e.code] },
    )
    socket.current = ws

    ws.addEventListener('open', () => {
      setStatus('open')
      dispatch({ type: 'connected' })
    })
    ws.addEventListener('close', (e) => setStatus(REFUSALS[e.code] ?? 'closed'))
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data as string) as ServerMessage
      if (message.type === 'left') setStatus('left')
      else dispatch(message)
    })

    return () => {
      ws.close()
      socket.current = null
    }
  }, [roomId, me.id])

  const send = useCallback((action: ClientAction) => {
    const seq = ++lastSeq.current
    dispatch({ type: 'sent', seq, action })
    const msg: ClientMessage = { type: 'action', seq, action }
    socket.current?.send(JSON.stringify(msg))
  }, [])

  const view = useMemo(() => currentView(room), [room])
  return { view, status, error: room.error, send }
}
