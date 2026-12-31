/** Whose turn it is. The app only shows it: out of turn everything can still be done, as instants need. */
import { MAX_PLAYERS } from './seats'

export interface Turn {
  player: string
  clockwise: boolean
}

interface Seated {
  id: string
  seat: number
  connected: boolean
}

/** The seats in the order they go around the table, clockwise on every screen (see seenFrom()). */
const CLOCKWISE = [0, 1, 3, 2]

/** Who plays after the player who has the turn: the next one who is here. Null if there is nobody else. */
function playerAfter(players: readonly Seated[], turn: Turn): string | null {
  const placeOf = (p: Seated) => CLOCKWISE.indexOf(p.seat % MAX_PLAYERS)
  const current = players.find((p) => p.id === turn.player)
  if (!current) return null
  const step = turn.clockwise ? 1 : -1
  const distance = (p: Seated) => ((placeOf(p) - placeOf(current)) * step + MAX_PLAYERS) % MAX_PLAYERS
  const others = players.filter((p) => p !== current).toSorted((a, b) => distance(a) - distance(b))
  return (others.find((p) => p.connected) ?? others[0])?.id ?? null
}

/** After "Paso". Alone, or if everybody else is away, it is my turn again. */
export function passTurn(players: readonly Seated[], turn: Turn): Turn {
  const next = playerAfter(players, turn)
  return next && players.some((p) => p.id === next && p.connected) ? { ...turn, player: next } : turn
}

/** After `id` leaves for good. `players` still has them, to know who sits next. */
export function turnWithout(players: readonly Seated[], turn: Turn | undefined, id: string): Turn | undefined {
  if (turn?.player !== id) return turn
  const next = playerAfter(players, turn)
  return next ? { ...turn, player: next } : undefined
}

/** The player who has it, or anybody if that one is away: otherwise the game would be stuck. */
export function canPass(players: readonly Seated[], turn: Turn | undefined, me: string): turn is Turn {
  return !!turn && (turn.player === me || !players.some((p) => p.id === turn.player && p.connected))
}
