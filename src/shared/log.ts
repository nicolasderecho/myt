/**
 * The log of moves: "21:05 Ana robó una carta". See docs/architecture.md, §52.
 *
 * Every entry is the same for everybody, so it must only say what everybody could see: a card has a
 * name here only if it was face up or went to the discard pile. viewFor() doesn't filter this.
 */
import { CARD_LABELS } from './cards'
import { isInstant, type Action, type CardId, type GameState, type PlayerId } from './game'
import { RING_LABELS, type Ring } from './rings'
import type { Token } from './tokens'
import { UNDOABLE_LABELS } from './undo'

export const MAX_LOG_ENTRIES = 50

export interface LogEntry {
  /** They grow by one. An entry can change while it is the last one: see `repeats`. */
  id: number
  player: PlayerId
  /** As they were then: the player can change their name, or leave. */
  name: string
  seat: number
  /** What comes after the name. */
  text: string
  at: number
  /** The next one joins this one if it is of the same player and has the same key: "robó 3 cartas". */
  repeats?: { key: string; count: number }
}

/** `text` gets how many there are in all, counting the entry it joins. */
type Move = string | { key: string; count: number; text: (count: number) => string }

/** Returns `after` with the entry of this action, if it has one. It is saved with the game, so it costs nothing. */
export function logged(before: GameState, after: GameState, actor: PlayerId, action: Action, at: number): GameState {
  const move = describe(before, after, actor, action)
  // Before: the action can rename them, or take them out. After: it can be the one that brings them.
  const player = [...before.players, ...after.players].find((p) => p.id === actor)
  if (!move || !player) return after

  const log = after.log ?? []
  const last = log.at(-1)
  const signature = { player: actor, name: player.name, seat: player.seat, at }
  if (typeof move === 'string') {
    return { ...after, log: append(log, { id: nextId(last), ...signature, text: move }) }
  }
  const joined = last?.player === actor && last.repeats?.key === move.key ? last : undefined
  const count = move.count + (joined?.repeats?.count ?? 0)
  const entry = { id: joined?.id ?? nextId(last), ...signature, text: move.text(count), repeats: { key: move.key, count } }
  return { ...after, log: append(joined ? log.slice(0, -1) : log, entry) }
}

const nextId = (last?: LogEntry) => (last?.id ?? 0) + 1
const append = (log: readonly LogEntry[], entry: LogEntry) => [...log, entry].slice(-MAX_LOG_ENTRIES)

/** In the page: `news` has the new entries, and the last one again if it grew. */
export function mergeLog(log: readonly LogEntry[], news: readonly LogEntry[]): LogEntry[] {
  const first = news[0]?.id ?? Infinity
  return [...log.filter((e) => e.id < first), ...news].slice(-MAX_LOG_ENTRIES)
}

const cards = (n: number) => (n === 1 ? 'una carta' : `${n} cartas`)
const tokens = (token: Token, n: number) =>
  token === 'orb' ? (n === 1 ? 'un orbe' : `${n} orbes`) : n === 1 ? 'una gema' : `${n} gemas`

/**
 * Null: not worth an entry. No `default`, so that TypeScript asks for a decision when an action is added.
 * In Spanish, because it is only for the players to read.
 */
function describe(before: GameState, after: GameState, actor: PlayerId, action: Action): Move | null {
  const nameOf = (id?: PlayerId) => before.players.find((p) => p.id === id)?.name ?? 'alguien'
  const label = (id: CardId) => CARD_LABELS[before.cards[id]]

  switch (action.type) {
    // Phones lose the connection all the time, so only the first time.
    case 'join':
      return before.players.some((p) => p.id === actor) ? null : 'se sentó a la mesa'
    case 'leave':
      return null
    case 'giveUpSeat':
      return 'dejó la mesa'
    case 'removePlayer':
      return `sacó a ${nameOf(action.playerId)}`
    case 'rename':
      return action.name === nameOf(actor) ? null : `ahora se llama ${action.name}`

    case 'start':
      return `inició una partida. Empieza ${nameOf(after.turn?.player)}`
    case 'reset':
      return 'reinició la mesa'
    case 'setTurn':
      return `le dio el turno a ${nameOf(after.turn?.player)}`
    case 'pass':
      return action.player === actor ? 'terminó su turno' : `terminó el turno de ${nameOf(action.player)}`
    case 'deal':
      return `repartió ${cards(action.count)} a cada uno`

    case 'shuffle':
      return 'barajó el mazo'
    case 'recycleDiscard':
      return 'barajó el descarte y lo mandó al mazo'
    case 'undo':
      return before.undo ? `deshizo «${UNDOABLE_LABELS[before.undo.action]}»` : null
    case 'draw':
      return { key: 'draw', count: action.count, text: (n) => `robó ${cards(n)}` }
    case 'searchDeck':
      return action.open ? 'buscó en el mazo' : null
    case 'peekDeck':
      return `miró ${cards(action.count)} de arriba del mazo`
    // Not how many went where: the others aren't told.
    case 'returnPeeked':
      return 'devolvió al mazo las cartas que miraba'

    case 'showHand':
      return `le mostró ${cards(action.cardIds.length)} de su mano a ${nameOf(action.to)}`
    case 'stopShowing':
      return null
    case 'takeShown': {
      const owner = Object.keys(before.hands).find((id) => before.hands[id].includes(action.cardId))
      return `tomó una carta de la mano de ${nameOf(owner)}`
    }

    case 'play': {
      const from = before.discard.includes(action.cardId) ? ' del descarte' : ''
      return action.faceUp ? `jugó ${label(action.cardId)}${from}` : `jugó una carta${from} boca abajo`
    }
    case 'playFromDeck':
      return 'puso en la mesa una carta del mazo'
    // Only how the table or a hand is arranged.
    case 'move':
    case 'moveInHand':
    case 'rotate':
      return null
    // Seen in both cases: after turning it up, or before turning it down.
    case 'flip':
      return after.table.find((c) => c.id === action.cardId)?.faceUp
        ? `dio vuelta ${label(action.cardId)}`
        : `puso boca abajo ${label(action.cardId)}`
    case 'discard':
      return `descartó ${label(action.cardId)}`
    case 'use': {
      // All of it is in the public notice.
      const how = after.lastMove?.how
      const verb = how === 'consumed' ? 'consumió' : how === 'exploded' ? 'hizo explotar' : 'usó'
      return `${verb} ${label(action.cardId)}${isInstant(before, actor, action.cardId) ? ' como instantánea' : ''}`
    }
    case 'takeToHand': {
      const { cardId } = action
      const onTable = before.table.find((c) => c.id === cardId)
      if (onTable) return `tomó ${onTable.faceUp ? label(cardId) : 'una carta boca abajo'} de la mesa`
      const pile = before.discard.includes(cardId) ? 'descarte' : 'mazo'
      return { key: `take:${pile}`, count: 1, text: (n) => `tomó ${cards(n)} del ${pile}` }
    }
    case 'returnToDeck': {
      const { cardId, position } = action
      const card = before.table.some((c) => c.id === cardId && c.faceUp) ? label(cardId) : 'una carta'
      return `puso ${card} ${position === 'top' ? 'arriba' : 'abajo'} del mazo`
    }

    // Both are refused for face-down cards.
    case 'changeLifeGems': {
      const left = after.table.find((c) => c.id === action.cardId)?.lifeGems ?? 0
      return { key: `life:${action.cardId}`, count: 1, text: () => `dejó ${label(action.cardId)} con ${left} de vida` }
    }
    case 'changeCounter': {
      const counter = after.table.find((c) => c.id === action.cardId)?.counter ?? 0
      return { key: `counter:${action.cardId}`, count: 1, text: () => `puso el contador de ${label(action.cardId)} en ${counter}` }
    }

    case 'askToken':
      return { key: `ask:${action.token}`, count: 1, text: (n) => `tomó ${tokens(action.token, n)}` }
    case 'discardToken':
      return { key: `drop:${action.token}`, count: 1, text: (n) => `descartó ${tokens(action.token, n)}` }
    case 'formGem':
      return 'formó una gema'
    case 'swapTokens':
      return `intercambió orbes y gemas con ${nameOf(action.with)}`
    case 'addBarrier':
      return { key: 'barrier', count: 1, text: (n) => `agregó ${n === 1 ? 'una barrera' : `${n} barreras`}` }
    case 'breakBarrier':
      return 'rompió una barrera'
    case 'drinkBeer':
      return 'tomó la cerveza y ganó la partida'

    // The rings are public.
    case 'markRing':
      return action.used ? `usó el ${RING_LABELS[action.ring]}` : `marcó sin usar el ${RING_LABELS[action.ring]}`
    // How many, but not which.
    case 'useEnergy':
      return `usó el ${RING_LABELS.energia} en ${cards(action.cardIds.length)}`
    case 'changeRingCounter': {
      const counter = ringsOf(after, actor).find((r) => r.kind === action.ring)?.counter ?? 0
      return { key: `ring:${action.ring}`, count: 1, text: () => `puso el contador del ${RING_LABELS[action.ring]} en ${counter}` }
    }
    case 'copyRing':
      return action.ring
        ? `copió el ${RING_LABELS[action.ring]} con el ${RING_LABELS.trucos}`
        : `dejó de copiar con el ${RING_LABELS.trucos}`
    case 'swapRing':
      return `cambió el ${RING_LABELS[action.ring]} por el ${newRing(before, after, actor)}`
    case 'discardRing':
      return `descartó el ${RING_LABELS[action.ring]}`
    case 'takeRing':
      return `recibió el ${newRing(before, after, actor)}`
  }
}

const ringsOf = (s: GameState, id: PlayerId): Ring[] => s.players.find((p) => p.id === id)?.rings ?? []

function newRing(before: GameState, after: GameState, id: PlayerId): string {
  const had = ringsOf(before, id)
  const ring = ringsOf(after, id).find((r) => !had.some((old) => old.kind === r.kind))
  return ring ? RING_LABELS[ring.kind] : 'otro anillo'
}
