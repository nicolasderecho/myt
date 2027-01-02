/**
 * What the client knows about the room: the last view from the server, plus my
 * actions it hasn't answered yet. What we show is always
 *
 *   server view + pending actions replayed on top
 *
 * so confirming an action or rolling it back are the same operation: remove it
 * from `pending` and recompute. No undo code is needed. The server says which
 * actions it has dealt with through `ack`, the sequence number we sent.
 */
import { predict } from '../shared/predict'
import type { ClientAction, ServerMessage } from '../shared/protocol'
import type { PlayerView } from '../shared/view'

export interface RoomState {
  server: PlayerView | null
  pending: { seq: number; action: ClientAction }[]
  error: string | null
}

export type RoomEvent =
  | Extract<ServerMessage, { type: 'state' | 'error' }> // the others don't change the game
  | { type: 'sent'; seq: number; action: ClientAction }
  | { type: 'connected' }
  | { type: 'interrupted' }
  | { type: 'errorClosed' }

export const initialRoomState: RoomState = { server: null, pending: [], error: null }

export function roomReducer(s: RoomState, event: RoomEvent): RoomState {
  switch (event.type) {
    case 'sent':
      return { ...s, error: null, pending: [...s.pending, { seq: event.seq, action: event.action }] }
    case 'state':
      return { ...s, server: event.view, pending: unanswered(s, event.ack) }
    case 'error':
      return { ...s, error: event.message, pending: unanswered(s, event.ack) }
    case 'errorClosed':
      return { ...s, error: null }
    case 'connected':
    case 'interrupted':
      // Whatever was in flight may be lost and never answered. Trust the server.
      return { ...s, pending: [] }
  }
}

/** The socket keeps order, so an ack also covers everything sent before it. */
function unanswered(s: RoomState, ack = 0) {
  return s.pending.filter((p) => p.seq > ack)
}

export function currentView({ server, pending }: RoomState): PlayerView | null {
  return server && pending.reduce((view, p) => predict(view, p.action), server)
}
