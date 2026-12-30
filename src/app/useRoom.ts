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
import { ROOM_FULL_CODE, type ClientAction, type ClientMessage, type ServerMessage } from '../shared/protocol'
import type { Identity } from './identity'
import { currentView, initialRoomState, roomReducer } from './roomState'

export type ConnectionStatus = 'connecting' | 'open' | 'closed' | 'full' | 'left'

export function useRoom(roomId: string, me: Identity) {
  const [room, dispatch] = useReducer(roomReducer, initialRoomState)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const lastSeq = useRef(0)
  const socket = useRef<ReconnectingWebSocket | null>(null)

  useEffect(() => {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    const params = new URLSearchParams({ playerId: me.id, name: me.name })
    const ws = new ReconnectingWebSocket(
      `${protocol}://${location.host}/api/rooms/${roomId}/ws?${params}`,
      [],
      { shouldReconnectOnClose: (e) => e.code !== ROOM_FULL_CODE }, // trying again wouldn't help
    )
    socket.current = ws

    ws.addEventListener('open', () => {
      setStatus('open')
      dispatch({ type: 'connected' })
    })
    ws.addEventListener('close', (e) => setStatus(e.code === ROOM_FULL_CODE ? 'full' : 'closed'))
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data as string) as ServerMessage
      if (message.type === 'left') setStatus('left')
      else dispatch(message)
    })

    return () => {
      ws.close()
      socket.current = null
    }
  }, [roomId, me.id, me.name])

  const send = useCallback((action: ClientAction) => {
    const seq = ++lastSeq.current
    dispatch({ type: 'sent', seq, action })
    const msg: ClientMessage = { type: 'action', seq, action }
    socket.current?.send(JSON.stringify(msg))
  }, [])

  const view = useMemo(() => currentView(room), [room])
  return { view, status, error: room.error, send }
}
