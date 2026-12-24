/**
 * Connects to a room over WebSocket and exposes the latest server view.
 *
 * Uses partysocket's ReconnectingWebSocket: if the connection drops (Wi-Fi
 * blip, phone sleeping, server redeploy) it reconnects with backoff, and the
 * server re-sends our view on join, so the UI self-heals.
 *
 * The client is "dumb": it never changes game state locally. It sends
 * intents (actions) and renders whatever the server says the state is.
 */
import ReconnectingWebSocket from 'partysocket/ws'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientAction, ClientMessage, ServerMessage } from '../shared/protocol'
import type { PlayerView } from '../shared/view'
import type { Identity } from './identity'

export type ConnectionStatus = 'connecting' | 'open' | 'closed'

export function useRoom(roomId: string, me: Identity) {
  const [view, setView] = useState<PlayerView | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [error, setError] = useState<string | null>(null)
  const socket = useRef<ReconnectingWebSocket | null>(null)

  useEffect(() => {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    const params = new URLSearchParams({ playerId: me.id, name: me.name })
    const ws = new ReconnectingWebSocket(
      `${protocol}://${location.host}/api/rooms/${roomId}/ws?${params}`,
    )
    socket.current = ws

    ws.addEventListener('open', () => setStatus('open'))
    ws.addEventListener('close', () => setStatus('closed'))
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data as string) as ServerMessage
      if (msg.type === 'state') setView(msg.view)
      else setError(msg.message)
    })

    return () => {
      ws.close()
      socket.current = null
    }
  }, [roomId, me.id, me.name])

  const send = useCallback((action: ClientAction) => {
    setError(null)
    const msg: ClientMessage = { type: 'action', action }
    socket.current?.send(JSON.stringify(msg))
  }, [])

  return { view, status, error, send }
}
