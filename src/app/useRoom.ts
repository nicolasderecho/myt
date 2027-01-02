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
import { isTooFast, MAX_CHAT_MESSAGES, MESSAGES_PER_FLOOD, type ChatMessage } from '../shared/chat'
import { mergeLog, type LogEntry } from '../shared/log'
import type { Outage } from '../shared/outage'
import { DAILY_LIMIT_CODE, ROOM_FULL_CODE, ROOM_GONE_CODE, type ClientAction, type ClientMessage, type ServerMessage } from '../shared/protocol'
import { findOutage, ServerProblem } from './api'
import type { Identity } from './identity'
import { currentView, initialRoomState, roomReducer } from './roomState'

export type ConnectionStatus = 'connecting' | 'open' | 'closed' | 'full' | 'gone' | 'left'

/** The server doesn't let me in, and trying again wouldn't help. */
const REFUSALS: Partial<Record<number, ConnectionStatus>> = { [ROOM_FULL_CODE]: 'full', [ROOM_GONE_CODE]: 'gone' }

/** What happened with a chat message I tried to send. */
export type ChatResult = 'sent' | 'offline' | 'tooFast'

/** After so many failed connections in a row, ask why. */
const FAILURES_TO_ASK = 3
/** An action without an answer for this long is lost: connect again, and show what the server has. */
const ANSWER_MS = 10_000

export function useRoom(roomId: string, me: Identity) {
  const [room, dispatch] = useReducer(roomReducer, initialRoomState)
  const [chat, setChat] = useState<readonly ChatMessage[]>([])
  const [log, setLog] = useState<readonly LogEntry[]>([])
  const chatTimes = useRef<number[]>([])
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [problem, setProblem] = useState<ServerProblem | null>(null)
  const [attempt, setAttempt] = useState(0)
  const lastSeq = useRef(0)
  const answerTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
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
      { shouldReconnectOnClose: (e) => !REFUSALS[e.code] && e.code !== DAILY_LIMIT_CODE },
    )
    socket.current = ws
    let failures = 0

    /** No more tries until the player asks: every open tab would use up the limit of the next day. */
    const stop = (outage: Outage) => {
      if (socket.current !== ws) return // already stopped, or another connection replaced it
      socket.current = null
      clearTimeout(answerTimer.current)
      ws.close()
      dispatch({ type: 'interrupted' })
      setStatus('closed')
      setProblem(new ServerProblem(outage))
    }

    ws.addEventListener('open', () => {
      setStatus('open')
      clearTimeout(answerTimer.current)
      dispatch({ type: 'connected' })
    })
    ws.addEventListener('close', async (e) => {
      if (socket.current !== ws) return
      if (e.code === DAILY_LIMIT_CODE) return stop('dailyLimit')
      setStatus(REFUSALS[e.code] ?? 'closed')
      if (REFUSALS[e.code] || ++failures % FAILURES_TO_ASK !== 0) return
      const outage = await findOutage()
      if (outage && failures > 0) stop(outage)
    })
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data as string) as ServerMessage
      failures = 0
      switch (message.type) {
        case 'outage':
          return stop(message.outage)
        case 'left':
          return setStatus('left')
        case 'chatHistory':
          setLog(message.log ?? [])
          return setChat(message.messages)
        case 'chatMessage':
          return setChat((chat) => [...chat, message.message].slice(-MAX_CHAT_MESSAGES))
        case 'state':
        case 'error': // and not `default`: after a deploy, the server can send what this page doesn't know
          if (message.type === 'state' && message.log) setLog((log) => mergeLog(log, message.log!))
          if ((message.ack ?? 0) >= lastSeq.current) clearTimeout(answerTimer.current)
          dispatch(message)
      }
    })

    return () => {
      clearTimeout(answerTimer.current)
      socket.current = null
      ws.close()
    }
  }, [roomId, me.id, attempt])

  const send = useCallback((action: ClientAction) => {
    const ws = socket.current
    if (!ws) return // stopped by a problem of the server
    const seq = ++lastSeq.current
    dispatch({ type: 'sent', seq, action })
    const msg: ClientMessage = { type: 'action', seq, action }
    ws.send(JSON.stringify(msg))
    clearTimeout(answerTimer.current)
    answerTimer.current = setTimeout(() => {
      if (ws.readyState === ws.OPEN) ws.reconnect()
    }, ANSWER_MS)
  }, [])

  /** Nothing is shown until the server sends it back, as to the others: a chat can wait. */
  const sendChat = useCallback((text: string): ChatResult => {
    const ws = socket.current
    if (ws?.readyState !== WebSocket.OPEN) return 'offline'
    const now = Date.now()
    if (isTooFast(chatTimes.current, now, MESSAGES_PER_FLOOD)) return 'tooFast'
    chatTimes.current = [...chatTimes.current, now].slice(-MESSAGES_PER_FLOOD)
    const msg: ClientMessage = { type: 'chat', text }
    ws.send(JSON.stringify(msg))
    return 'sent'
  }, [])

  const closeError = useCallback(() => dispatch({ type: 'errorClosed' }), [])

  const retry = useCallback(() => {
    setProblem(null)
    setStatus('connecting')
    setAttempt((n) => n + 1) // runs the effect again
  }, [])

  const view = useMemo(() => currentView(room), [room])
  return { view, status, error: room.error, closeError, problem, chat, log, send, sendChat, retry }
}
