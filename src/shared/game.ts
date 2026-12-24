/**
 * The game core: state + a pure reducer.
 *
 *   applyAction(state, actorId, action, rng) -> { ok, state } | { ok: false, error }
 *
 * This is a "functional core, imperative shell" design. Everything here is
 * pure (no I/O, no clocks, no Math.random), so it is trivially unit-tested and
 * can run anywhere: the server is authoritative and runs it, but nothing stops
 * the client from running it too (e.g. for optimistic updates later).
 *
 * This is a *sandbox* like Tabletop Simulator: it does NOT enforce the card
 * game's rules (action points, effects...). It only guarantees physical
 * consistency: every card is in exactly one place, and you can only touch
 * cards you are allowed to touch (e.g. not another player's hand).
 */
import { buildDeckKinds, type CardKind } from './cards'
import type { ClientAction } from './protocol'
import { shuffle, type Rng } from './rng'

export type PlayerId = string
export type CardId = string

export interface Player {
  id: PlayerId
  name: string
  connected: boolean
}

export interface TableCard {
  id: CardId
  /** Normalized position (0..1) of the card's center within the table. */
  x: number
  y: number
  faceUp: boolean
  /** "Tapped"/rotated 90°, handy to mark a card as used. */
  rotated: boolean
}

export interface GameState {
  /** Which kind each card id is. Ids are random (c1..c40) so they leak nothing. */
  cards: Record<CardId, CardKind>
  /** Face-down draw pile. The TOP of the deck is the END of the array. */
  deck: CardId[]
  /** Face-up discard pile. The TOP is the END of the array. */
  discard: CardId[]
  hands: Record<PlayerId, CardId[]>
  /** Cards on the table. Array order = stacking order (last is drawn on top). */
  table: TableCard[]
  /** Seats, in join order. */
  players: Player[]
  /** Incremented on every successful action; lets clients detect staleness. */
  version: number
}

/** Actions only the server can issue (driven by connections, not by clients). */
export type SystemAction = { type: 'join'; name: string } | { type: 'leave' }
export type Action = ClientAction | SystemAction

export type ActionResult = { ok: true; state: GameState } | { ok: false; error: string }

export function createGame(rng: Rng): GameState {
  const kinds = shuffle(buildDeckKinds(), rng)
  const cards: Record<CardId, CardKind> = {}
  kinds.forEach((kind, i) => (cards[`c${i + 1}`] = kind))
  return {
    cards,
    deck: shuffle(Object.keys(cards), rng),
    discard: [],
    hands: {},
    table: [],
    players: [],
    version: 0,
  }
}

const fail = (error: string): ActionResult => ({ ok: false, error })

export function applyAction(
  state: GameState,
  actor: PlayerId,
  action: Action,
  rng: Rng,
): ActionResult {
  if (action.type === 'join') return bump(join(state, actor, action.name))
  if (!state.players.some((p) => p.id === actor)) return fail('You are not in this game')

  const result = reduce(state, actor, action, rng)
  return result.ok ? bump(result.state) : result
}

function bump(state: GameState): ActionResult {
  return { ok: true, state: { ...state, version: state.version + 1 } }
}

function reduce(s: GameState, actor: PlayerId, action: Action, rng: Rng): ActionResult {
  switch (action.type) {
    case 'join':
      return { ok: true, state: join(s, actor, action.name) }

    case 'leave':
      return { ok: true, state: updatePlayer(s, actor, { connected: false }) }

    case 'rename':
      return { ok: true, state: updatePlayer(s, actor, { name: action.name }) }

    case 'shuffle':
      return { ok: true, state: { ...s, deck: shuffle(s.deck, rng) } }

    case 'draw': {
      if (s.deck.length < action.count) return fail('Not enough cards in the deck')
      const drawn = s.deck.slice(-action.count).reverse()
      return {
        ok: true,
        state: {
          ...s,
          deck: s.deck.slice(0, -action.count),
          hands: { ...s.hands, [actor]: [...s.hands[actor], ...drawn] },
        },
      }
    }

    case 'deal': {
      const seated = s.players.filter((p) => p.connected).map((p) => p.id)
      if (s.deck.length < action.count * seated.length) return fail('Not enough cards to deal')
      const deck = [...s.deck]
      const hands = { ...s.hands }
      for (let round = 0; round < action.count; round++) {
        for (const id of seated) hands[id] = [...hands[id], deck.pop()!]
      }
      return { ok: true, state: { ...s, deck, hands } }
    }

    case 'play': {
      if (!s.hands[actor].includes(action.cardId)) return fail('That card is not in your hand')
      const { cardId, x, y, faceUp } = action
      return {
        ok: true,
        state: {
          ...s,
          hands: { ...s.hands, [actor]: without(s.hands[actor], cardId) },
          table: [...s.table, { id: cardId, x, y, faceUp, rotated: false }],
        },
      }
    }

    case 'move': {
      const card = s.table.find((c) => c.id === action.cardId)
      if (!card) return fail('That card is not on the table')
      const moved = { ...card, x: action.x, y: action.y }
      // Bring to front: remove and re-append.
      return { ok: true, state: { ...s, table: [...s.table.filter((c) => c !== card), moved] } }
    }

    case 'flip':
      return updateTableCard(s, action.cardId, (c) => ({ ...c, faceUp: !c.faceUp }))

    case 'rotate':
      return updateTableCard(s, action.cardId, (c) => ({ ...c, rotated: !c.rotated }))

    case 'discard': {
      const taken = takeCard(s, actor, action.cardId, ['hand', 'table'])
      if (!taken) return fail('You cannot discard that card')
      return { ok: true, state: { ...taken, discard: [...taken.discard, action.cardId] } }
    }

    case 'takeToHand': {
      const taken = takeCard(s, actor, action.cardId, ['table', 'discard'])
      if (!taken) return fail('You cannot take that card')
      return {
        ok: true,
        state: { ...taken, hands: { ...taken.hands, [actor]: [...taken.hands[actor], action.cardId] } },
      }
    }

    case 'returnToDeck': {
      const taken = takeCard(s, actor, action.cardId, ['hand', 'table', 'discard'])
      if (!taken) return fail('You cannot return that card')
      const deck =
        action.position === 'top' ? [...taken.deck, action.cardId] : [action.cardId, ...taken.deck]
      return { ok: true, state: { ...taken, deck } }
    }

    case 'reset': {
      const hands = Object.fromEntries(Object.keys(s.hands).map((id) => [id, []]))
      return {
        ok: true,
        state: { ...s, deck: shuffle(Object.keys(s.cards), rng), discard: [], table: [], hands },
      }
    }
  }
}

function join(s: GameState, id: PlayerId, name: string): GameState {
  if (s.players.some((p) => p.id === id)) return updatePlayer(s, id, { name, connected: true })
  return {
    ...s,
    players: [...s.players, { id, name, connected: true }],
    hands: { ...s.hands, [id]: [] },
  }
}

function updatePlayer(s: GameState, id: PlayerId, patch: Partial<Player>): GameState {
  return { ...s, players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) }
}

function updateTableCard(
  s: GameState,
  cardId: CardId,
  update: (c: TableCard) => TableCard,
): ActionResult {
  if (!s.table.some((c) => c.id === cardId)) return fail('That card is not on the table')
  return { ok: true, state: { ...s, table: s.table.map((c) => (c.id === cardId ? update(c) : c)) } }
}

type Zone = 'hand' | 'table' | 'discard'

/**
 * Removes a card from the first allowed zone that holds it.
 * 'hand' means the ACTOR's hand only — you can never take from someone else's.
 * Returns null if the card is not in any allowed zone.
 */
function takeCard(s: GameState, actor: PlayerId, cardId: CardId, zones: Zone[]): GameState | null {
  if (zones.includes('hand') && s.hands[actor].includes(cardId)) {
    return { ...s, hands: { ...s.hands, [actor]: without(s.hands[actor], cardId) } }
  }
  if (zones.includes('table') && s.table.some((c) => c.id === cardId)) {
    return { ...s, table: s.table.filter((c) => c.id !== cardId) }
  }
  if (zones.includes('discard') && s.discard.includes(cardId)) {
    return { ...s, discard: without(s.discard, cardId) }
  }
  return null
}

function without<T>(list: readonly T[], item: T): T[] {
  return list.filter((x) => x !== item)
}
