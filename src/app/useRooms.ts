/**
 * The lobby's list of rooms. It loads when the page opens, when the player asks and when they
 * come back to the tab (say, from the chat where a friend wrote "I created it").
 *
 * No polling: each load is a billed request, and an open lobby would make them all day.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RoomSummary } from '../shared/lobby'
import { ServerProblem, type LobbyApi } from './api'

/** Wait after a successful load. A courtesy, not protection: reloading the page skips it. */
const WAIT_MS = 10_000

export function useRooms(api: LobbyApi, firstLoadDelayMs: number) {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [problem, setProblem] = useState<ServerProblem | null>(null)
  const [loading, setLoading] = useState(true) // the first load is on its way
  const [secondsLeft, setSecondsLeft] = useState(0)
  // When the next load is allowed. A ref, so that two calls in a row see it at once.
  const allowedAt = useRef(0)

  const refresh = useCallback(async () => {
    if (Date.now() < allowedAt.current) return
    allowedAt.current = Infinity // until this one is answered
    setLoading(true)
    try {
      setRooms(await api.listRooms())
      setFailed(false)
      setProblem(null)
      allowedAt.current = Date.now() + WAIT_MS
      setSecondsLeft(WAIT_MS / 1000)
    } catch (error) {
      setFailed(true)
      setProblem(error instanceof ServerProblem ? error : null)
      allowedAt.current = 0 // retry at once
    }
    setLoading(false)
  }, [api])

  useEffect(() => {
    const timer = setTimeout(refresh, firstLoadDelayMs)
    return () => clearTimeout(timer)
  }, [refresh, firstLoadDelayMs])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [refresh])

  const waiting = secondsLeft > 0
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => {
      // From the clock, not by subtracting: browsers slow down timers in background tabs.
      setSecondsLeft(Math.max(0, Math.ceil((allowedAt.current - Date.now()) / 1000)))
    }, 1000)
    return () => clearInterval(timer)
  }, [waiting])

  return { rooms, failed, problem, loading, secondsLeft, refresh }
}
