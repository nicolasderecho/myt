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
import { CARD_COUNTERS, buildDeckKinds, canBeInstant, howToUse, isObject, lifeGemsOf, type CardKind, type GameId } from './cards'
import type { LogEntry } from './log'
import type { ClientAction } from './protocol'
import { shuffle, type Rng } from './rng'
import { freeSeat, playPosition } from './seats'
import { ENERGY_CARDS, RINGS_PER_PLAYER, counterMax, dealRings, hasPower, nextCounter, randomRing, type Ring, type RingKind } from './rings'
import { GEMS_PER_BARRIER, GEMS_PER_BEER, ORBS_PER_GEM, hasTokens, tokensOf, type Token, type Tokens } from './tokens'
import { canPass, passTurn, turnWithout, type Turn } from './turns'
import { applyUndo, undoFor, undoOf, type Undo, type Undoable } from './undo'

/** What each player starts with (knowledge/reglas/armado.md). */
const STARTING_HAND = 3
const BARRIERS = 2

export type PlayerId = string
export type CardId = string

export interface Player {
  id: PlayerId
  name: string
  /** Which place at the table (0..3). Theirs until someone else takes it, see join(). */
  seat: number
  connected: boolean
  /** Looking through the deck right now. Optional: absent in rooms saved before it existed. */
  searchingDeck?: boolean
  /** Orbs and gems. Read it with tokensOf(). */
  tokens?: Tokens
  /** Only in the expansion. */
  rings?: Ring[]
}

export interface TableCard {
  id: CardId
  /** Normalized position (0..1) of the card's center within the table. */
  x: number
  y: number
  faceUp: boolean
  /**
   * Degrees, clockwise. Not wrapped at 360: from 345 to 360 a CSS transition turns 15°,
   * but from 345 to 0 it would spin all the way back.
   */
  rotation: number
  /** Red gems, once someone changed them. Read it with lifeGemsOf(). It is lost with the card's place. */
  lifeGems?: number
  /** What CARD_COUNTERS says this card counts. Absent is zero. Lost in the same way. */
  counter?: number
}

/** Something that everybody is told about. All of it is public. */
export type LastMove = {
  player: PlayerId
  /** Because they can leave. */
  name: string
  /** Of the state it made: tells two equal moves apart. */
  version: number
} & (
  // They put this card on the discard pile, and why.
  // `instant`: it cost no action points, thanks to the Anillo de Energía.
  | { how: DiscardedHow; kind: CardKind; instant?: true }
  | { how: 'undone'; action: Undoable }
)
type DiscardedHow = 'used' | 'consumed' | 'exploded' | 'discarded'

export interface GameState {
  /** Chosen when the room is created. Optional: rooms saved before there was a choice are of the base game. */
  game?: GameId
  /** Which kind each card id is. Ids are random (c1, c2…) so they leak nothing. */
  cards: Record<CardId, CardKind>
  /** Face-down draw pile. The TOP of the deck is the END of the array. */
  deck: CardId[]
  /** Face-up discard pile. The TOP is the END of the array. */
  discard: CardId[]
  hands: Record<PlayerId, CardId[]>
  /** Cards on the table. Array order = stacking order (last is drawn on top). */
  table: TableCard[]
  /**
   * Cards lifted off the top of the deck by a player who is looking at them, in draw
   * order. Not in `Player`, because players are public and these are secret.
   * Optional: absent in rooms saved before it existed.
   */
  peeks?: Record<PlayerId, CardId[]>
  /**
   * Cards of a hand that their owner (the key) is letting one other player see. They are still
   * in the hand. Not in `Player`, for the same reason as `peeks`: ids there would reach everybody.
   * Optional: absent in rooms saved before it existed.
   */
  shows?: Record<PlayerId, { to: PlayerId; cardIds: CardId[] }>
  /**
   * Cards of a hand that the power of the Anillo de Energía made instants. Secret: the others only know how many.
   * They stop being it when they leave that hand, whoever takes them.
   */
  instants?: Record<PlayerId, CardId[]>
  /**
   * Cards set aside when the game starts: 3 gems unlock one. Secret even for their owner.
   * A player who wasn't there at the start has no entry, unlike one who unlocked them all.
   */
  barriers?: Record<PlayerId, CardId[]>
  /** Absent before the first game and after it ends. */
  turn?: Turn
  /** Who won this game. With the name, because they can leave. */
  winner?: { id: PlayerId; name: string }
  /** To tell everybody, for a moment. */
  lastMove?: LastMove
  /** The last moves, in words. Public. Written by logged(), not here: it needs the time. A new game doesn't clear it. */
  log?: LogEntry[]
  /** How to undo the last action that can't be undone by hand. Secret. Read it with undoOf(), which says if it still can. */
  undo?: Undo
  /** How many times cards were shuffled, for clients to show it: nothing else in a view tells. */
  shuffles?: number
  /** How many games were started in this room, so clients can tell that this is another one. */
  gameNumber?: number
  /** Everyone with a seat, connected or not. */
  players: Player[]
  /** Incremented on every successful action; lets clients detect staleness. */
  version: number
}

/** Actions only the server can issue (driven by connections, not by clients). */
export type SystemAction = { type: 'join'; name: string } | { type: 'leave' }
export type Action = ClientAction | SystemAction

export type ActionResult = { ok: true; state: GameState } | { ok: false; error: string }

export function createGame(rng: Rng, game: GameId = 'base'): GameState {
  const kinds = shuffle(buildDeckKinds(game), rng)
  const cards: Record<CardId, CardKind> = {}
  kinds.forEach((kind, i) => (cards[`c${i + 1}`] = kind))
  return {
    game,
    cards,
    deck: shuffle(Object.keys(cards), rng),
    discard: [],
    hands: {},
    table: [],
    players: [],
    version: 0,
  }
}

/** In Spanish, because players see it: they can click faster than the answers arrive, or somebody else can be first. */
const fail = (error: string): ActionResult => ({ ok: false, error })
const tooFewCards = (s: GameState) => (s.deck.length === 0 ? 'No quedan cartas en el mazo' : 'No quedan tantas cartas en el mazo')

export function applyAction(
  state: GameState,
  actor: PlayerId,
  action: Action,
  rng: Rng,
): ActionResult {
  if (action.type === 'join') {
    const joined = join(state, actor, action.name)
    return joined ? bump(joined) : fail('La sala está llena')
  }
  if (!state.players.some((p) => p.id === actor)) return fail('No estás en esta partida')

  const result = reduce(state, actor, action, rng)
  if (!result.ok) return result
  const undo = action.type !== 'leave' && undoFor(state, result.state, actor, action)
  return bump(undo ? { ...result.state, undo } : result.state)
}

function bump(state: GameState): ActionResult {
  return { ok: true, state: { ...forgetInstants(endStaleShows(state)), version: state.version + 1 } }
}

function reduce(s: GameState, actor: PlayerId, action: Exclude<Action, { type: 'join' }>, rng: Rng): ActionResult {
  switch (action.type) {
    case 'leave':
      return { ok: true, state: leave(s, actor) }

    case 'giveUpSeat':
      return { ok: true, state: giveUpSeat(s, actor) }

    case 'removePlayer': {
      // Someone else can be faster while I confirm.
      const target = s.players.find((p) => p.id === action.playerId)
      if (!target) return fail('Ese jugador ya no está')
      if (target.connected) return fail('Ese jugador ya volvió')
      return { ok: true, state: giveUpSeat(s, target.id) }
    }

    case 'rename':
      return { ok: true, state: updatePlayer(s, actor, { name: action.name }) }

    case 'searchDeck':
      return { ok: true, state: updatePlayer(s, actor, { searchingDeck: action.open }) }

    case 'peekDeck': {
      if (s.peeks?.[actor]) return fail('Ya estás mirando cartas')
      if (s.deck.length < action.count) return fail(tooFewCards(s))
      const seen = s.deck.slice(-action.count).reverse()
      return {
        ok: true,
        state: { ...s, deck: s.deck.slice(0, -action.count), peeks: { ...s.peeks, [actor]: seen } },
      }
    }

    case 'returnPeeked': {
      const seen = s.peeks?.[actor]
      if (!seen) return fail('No estás mirando cartas')
      const returned = [...action.top, ...action.bottom]
      if (returned.length !== seen.length || !seen.every((id) => returned.includes(id))) {
        return fail('Esas no son las cartas que estás mirando')
      }
      return { ok: true, state: putBack(s, actor, action.top, action.bottom) }
    }

    case 'showHand': {
      const { to, cardIds } = action
      if (to === actor) return fail('Ya ves tu mano')
      if (new Set(cardIds).size < cardIds.length || !cardIds.every((id) => s.hands[actor].includes(id))) {
        return fail('Esas cartas ya no están en tu mano')
      }
      // They can leave while I choose the cards.
      if (!s.players.some((p) => p.id === to && p.connected)) return fail('Ese jugador ya no está')
      return { ok: true, state: { ...s, shows: { ...s.shows, [actor]: { to, cardIds } } } }
    }

    case 'stopShowing': {
      const show = s.shows?.[action.owner]
      if (!show || (actor !== action.owner && actor !== show.to)) return fail('Esas cartas ya no se muestran')
      return { ok: true, state: endShow(s, action.owner) }
    }

    case 'takeShown': {
      const { cardId } = action
      const [owner] =
        Object.entries(s.shows ?? {}).find(([, show]) => show.to === actor && show.cardIds.includes(cardId)) ?? []
      // The owner can play it, or stop showing it, while I choose.
      if (!owner) return fail('Esa carta ya no se muestra')
      const hands = {
        ...s.hands,
        [owner]: without(s.hands[owner], cardId),
        [actor]: [...s.hands[actor], cardId],
      }
      // It ends here, so nobody keeps a second one.
      return { ok: true, state: { ...endShow(s, owner), hands } }
    }

    case 'shuffle':
      return { ok: true, state: { ...s, deck: shuffle(s.deck, rng), shuffles: oneMoreShuffle(s) } }

    case 'draw': {
      if (s.deck.length < action.count) return fail(tooFewCards(s))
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
      const dealt = deal(s, action.count)
      return dealt ? { ok: true, state: dealt } : fail('No hay cartas para repartir tantas')
    }

    // All in one action: nobody can draw in between, and nobody sees a half-started game.
    case 'start': {
      const dealt = deal(gather(s, rng), STARTING_HAND)
      const present = s.players.filter((p) => p.connected)
      const turn = turnFor(s, action.first, action.clockwise ?? true, rng)
      if (!turn) return fail('Ese jugador ya no está')
      if (!dealt || dealt.deck.length < BARRIERS * present.length) return fail('No hay cartas para tantos jugadores')
      const deck = [...dealt.deck]
      const barriers = Object.fromEntries(present.map((p) => [p.id, deck.splice(-BARRIERS)]))
      const started = { ...dealt, deck, barriers, turn }
      if (s.game !== 'expansion') return { ok: true, state: started }
      const rings = dealRings(present.map((p) => p.id), rng)
      const players = started.players.map((p) => ({ ...p, rings: rings.get(p.id) }))
      return { ok: true, state: { ...started, players } }
    }

    // For a game started by hand, or to correct the turn or the direction in any other.
    case 'setTurn': {
      if (s.winner) return fail('La partida ya terminó')
      const turn = turnFor(s, action.player, action.clockwise, rng)
      return turn ? { ok: true, state: { ...s, turn } } : fail('Ese jugador ya no está')
    }

    case 'pass': {
      if (s.turn?.player !== action.player) return fail('Ese turno ya terminó')
      if (!canPass(s.players, s.turn, actor)) return fail('No es tu turno')
      return { ok: true, state: { ...s, turn: passTurn(s.players, s.turn) } }
    }

    case 'play': {
      const { cardId, x, y, faceUp } = action
      const taken = takeCard(s, actor, cardId, ['hand', 'discard'])
      if (!taken) return fail('Ya no podés jugar esa carta')
      return {
        ok: true,
        state: { ...taken, table: [...taken.table, { id: cardId, x, y, faceUp, rotation: 0 }] },
      }
    }

    case 'playFromDeck': {
      const top = s.deck.at(-1)
      if (!top) return fail('No quedan cartas en el mazo')
      const card = { id: top, x: action.x, y: action.y, faceUp: false, rotation: 0 }
      return { ok: true, state: { ...s, deck: s.deck.slice(0, -1), table: [...s.table, card] } }
    }

    case 'moveInHand': {
      if (!s.hands[actor].includes(action.cardId)) return fail('Esa carta ya no está en tu mano')
      const hand = without(s.hands[actor], action.cardId)
      hand.splice(action.index, 0, action.cardId) // past the end = last
      return { ok: true, state: { ...s, hands: { ...s.hands, [actor]: hand } } }
    }

    case 'move': {
      const card = s.table.find((c) => c.id === action.cardId)
      if (!card) return fail('Esa carta ya no está en la mesa')
      const moved = { ...card, x: action.x, y: action.y }
      // Bring to front: remove and re-append.
      return { ok: true, state: { ...s, table: [...s.table.filter((c) => c !== card), moved] } }
    }

    case 'flip':
      return updateTableCard(s, action.cardId, (c) => ({ ...c, faceUp: !c.faceUp }))

    case 'rotate':
      return updateTableCard(s, action.cardId, (c) => ({ ...c, rotation: c.rotation + action.by }))

    // Without gems the card stays: it is destroyed only after the others had a chance to answer.
    case 'changeLifeGems': {
      const { cardId, by } = action
      const card = s.table.find((c) => c.id === cardId)
      // One error for all, so it can't be used to find out what a face-down card is.
      if (!card?.faceUp || !isObject(s.cards[cardId])) return fail('Eso no es un objeto en la mesa')
      const lifeGems = lifeGemsOf(s.cards[cardId], card) + by
      if (lifeGems < 0) return fail('No le quedan gemas rojas')
      return updateTableCard(s, cardId, (c) => ({ ...c, lifeGems }))
    }

    case 'changeCounter': {
      const { cardId, by } = action
      const card = s.table.find((c) => c.id === cardId)
      // One error for all, as with the red gems.
      if (!card?.faceUp || !CARD_COUNTERS[s.cards[cardId]]) return fail('Esa carta no tiene contador')
      const counter = (card.counter ?? 0) + by
      if (counter < 0) return fail('El contador ya está en cero')
      return updateTableCard(s, cardId, (c) => ({ ...c, counter }))
    }

    case 'discard': {
      const taken = takeCard(s, actor, action.cardId, ['hand', 'table', 'deck'])
      if (!taken) return fail('Ya no podés descartar esa carta')
      return { ok: true, state: putOnDiscard(taken, actor, action.cardId, 'discarded') }
    }

    // The same as discarding, but it means something else: the effect is applied (by the players).
    case 'use': {
      const { cardId } = action
      const taken = takeCard(s, actor, cardId, ['hand', 'table'])
      // Somebody else can take it, or turn it over, first.
      if (!taken) return fail('Esa carta ya no está')
      const onTable = s.table.find((c) => c.id === cardId)
      if (onTable && !onTable.faceUp) return fail('Esa carta está boca abajo')
      const instant = isInstant(s, actor, cardId)
      const how = howToUse(s.cards[cardId], onTable ? 'table' : 'hand', instant)
      if (!how) return fail('Esa carta no se puede usar desde ahí')
      return { ok: true, state: putOnDiscard(taken, actor, cardId, how, instant) }
    }

    case 'takeToHand': {
      const taken = takeCard(s, actor, action.cardId, ['table', 'discard', 'deck'])
      if (!taken) return fail('Ya no podés tomar esa carta')
      return {
        ok: true,
        state: { ...taken, hands: { ...taken.hands, [actor]: [...taken.hands[actor], action.cardId] } },
      }
    }

    case 'returnToDeck': {
      const taken = takeCard(s, actor, action.cardId, ['hand', 'table', 'discard', 'deck'])
      if (!taken) return fail('Ya no podés devolver esa carta')
      const deck =
        action.position === 'top' ? [...taken.deck, action.cardId] : [action.cardId, ...taken.deck]
      return { ok: true, state: { ...taken, deck } }
    }

    case 'askToken':
      return { ok: true, state: addTokens(s, actor, { [action.token]: 1 }) }

    case 'discardToken': {
      if (myTokens(s, actor)[action.token] < 1) return fail('No te queda ninguno para descartar')
      return { ok: true, state: addTokens(s, actor, { [action.token]: -1 }) }
    }

    // Never by itself: first the others may want to answer to the third orb.
    case 'formGem': {
      if (myTokens(s, actor).orb < ORBS_PER_GEM) return fail('No te alcanzan los orbes')
      return { ok: true, state: addTokens(s, actor, { orb: -ORBS_PER_GEM, gem: 1 }) }
    }

    // The only action that changes the orbs and gems of somebody else. By hand, both would have to
    // remember how many there were and add or discard them one by one.
    case 'swapTokens': {
      if (s.game !== 'expansion') return fail('En esta partida no hay Balanza')
      if (action.with === actor) return fail('No podés intercambiar con vos')
      const other = s.players.find((p) => p.id === action.with)
      // They can leave while I choose.
      if (!other) return fail('Ese jugador ya no está')
      const mine = myTokens(s, actor)
      return {
        ok: true,
        state: updatePlayer(updatePlayer(s, actor, { tokens: tokensOf(other) }), other.id, { tokens: mine }),
      }
    }

    // Not by itself either, for the same reason: they may want to destroy the third gem.
    // The first in line, so after undoing a broken barrier the next one to break is the same card.
    case 'addBarrier': {
      const top = s.deck.at(-1)
      if (!top) return fail('No quedan cartas en el mazo')
      const mine = [top, ...(s.barriers?.[actor] ?? [])]
      return { ok: true, state: { ...s, deck: s.deck.slice(0, -1), barriers: { ...s.barriers, [actor]: mine } } }
    }

    case 'breakBarrier': {
      const [cardId, ...left] = s.barriers?.[actor] ?? []
      if (!cardId) return fail('No te quedan barreras')
      if (myTokens(s, actor).gem < GEMS_PER_BARRIER) return fail('No te alcanzan las gemas')
      const paid = addTokens(s, actor, { gem: -GEMS_PER_BARRIER })
      return {
        ok: true,
        state: {
          ...paid,
          barriers: { ...s.barriers, [actor]: left },
          hands: { ...s.hands, [actor]: [...s.hands[actor], cardId] },
        },
      }
    }

    // The table stays as it is, and the cards can still be moved: only `winner` says that it's over.
    case 'drinkBeer': {
      if (s.winner) return fail(`${s.winner.name} ya ganó la cerveza`) // two can try at once
      if (s.barriers?.[actor]?.length !== 0) return fail('Todavía te quedan barreras')
      if (myTokens(s, actor).gem < GEMS_PER_BEER) return fail('No te alcanzan las gemas')
      const { id, name } = s.players.find((p) => p.id === actor)!
      return { ok: true, state: { ...s, winner: { id, name }, turn: undefined } }
    }

    // The app doesn't know what a power does: this only tells everybody that it is spent.
    case 'markRing': {
      if (!hasPower(action.ring)) return fail('Ese anillo no tiene un poder para usar')
      // Taken back: its cards too, to choose them again.
      const state = action.ring === 'energia' && !action.used ? { ...s, instants: { ...s.instants, [actor]: [] } } : s
      return replaceRing(state, actor, action.ring, (ring) => [{ ...ring, used: action.used || undefined }])
    }

    case 'useEnergy': {
      const { cardIds } = action
      if (ringsOf(s, actor).find((r) => r.kind === 'energia')?.used) return fail('Ese poder ya se usó')
      if (new Set(cardIds).size < cardIds.length || cardIds.length > ENERGY_CARDS) return fail('Son demasiadas cartas')
      // Somebody can take one while I choose.
      if (!cardIds.every((id) => s.hands[actor].includes(id))) return fail('Esas cartas ya no están en tu mano')
      if (!cardIds.every((id) => canBeInstant(s.cards[id]))) return fail('Esa carta no puede ser instantánea')
      const instants = { ...s.instants, [actor]: cardIds }
      return replaceRing({ ...s, instants }, actor, 'energia', (ring) => [{ ...ring, used: true }])
    }

    // By hand, like the counters of the cards: turns can be skipped or corrected.
    case 'changeRingCounter': {
      const mine = ringsOf(s, actor).find((r) => r.kind === action.ring)
      if (!mine) return fail('Ya no tenés ese anillo')
      const max = counterMax(mine)
      if (!max) return fail('Ese anillo no tiene contador')
      const counter = nextCounter(mine, action.by, max)
      if (counter === null) return fail('El contador ya está en cero')
      return replaceRing(s, actor, action.ring, (ring) => [{ ...ring, counter }])
    }

    // The copy stays if its owner changes that ring later. When to choose again is up to the players.
    case 'copyRing': {
      const { ring: copies } = action
      const others = s.players.filter((p) => p.id !== actor).flatMap((p) => p.rings ?? [])
      if (copies && !others.some((r) => r.kind === copies)) return fail('Nadie más tiene ese anillo') // its owner can discard it first
      // A new ring, so what it counted is lost, as in the rules.
      return replaceRing(s, actor, 'trucos', (ring) => [
        ring.copies === copies ? ring : { kind: 'trucos', ...(copies && { copies }) },
      ])
    }

    case 'swapRing':
      // The old one counts as taken, so the new one is always different.
      return replaceRing(s, actor, action.ring, () => {
        const ring = randomRing(ringsInPlay(s), rng)
        return ring && [ring]
      })

    case 'discardRing':
      return replaceRing(s, actor, action.ring, () => [])

    case 'takeRing': {
      if (s.game !== 'expansion') return fail('En esta partida no hay anillos')
      const mine = ringsOf(s, actor)
      if (mine.length >= RINGS_PER_PLAYER) return fail('Ya tenés todos tus anillos')
      const ring = randomRing(ringsInPlay(s), rng)
      if (!ring) return fail('No quedan anillos')
      return { ok: true, state: updatePlayer(s, actor, { rings: [...mine, ring] }) }
    }

    case 'recycleDiscard': {
      if (s.discard.length === 0) return fail('No hay cartas en el descarte')
      // Shuffled here, not in a second step: everybody knows the order of the discard pile.
      // Only these cards, so the ones left in the deck stay on top as they were.
      const deck = [...shuffle(s.discard, rng), ...s.deck]
      return { ok: true, state: { ...s, deck, discard: [], shuffles: oneMoreShuffle(s) } }
    }

    case 'undo': {
      const undo = undoOf(s, actor)
      // Somebody can draw a card just before.
      if (!undo) return fail('Ya no se puede deshacer')
      const lastMove = { ...signature(s, actor), how: 'undone', action: undo.action } as const
      return { ok: true, state: { ...applyUndo(s, undo), lastMove } }
    }

    case 'reset':
      return { ok: true, state: gather(s, rng) }
  }
}

const oneMoreShuffle = (s: GameState) => (s.shuffles ?? 0) + 1

/** Every card back into a shuffled deck, and no orbs, gems or rings. What comes next is another game, even if it is started by hand. */
function gather(s: GameState, rng: Rng): GameState {
  return {
    ...s,
    deck: shuffle(Object.keys(s.cards), rng),
    shuffles: oneMoreShuffle(s),
    discard: [],
    table: [],
    hands: Object.fromEntries(Object.keys(s.hands).map((id) => [id, []])),
    peeks: {},
    barriers: {},
    winner: undefined,
    turn: undefined,
    lastMove: undefined,
    undo: undefined,
    gameNumber: (s.gameNumber ?? 0) + 1,
    players: s.players.map((p) => ({ ...p, tokens: undefined, rings: undefined })),
  }
}

/** The turn of that player, or of anybody here if none was chosen. Null if the chosen one is away. */
function turnFor(s: GameState, chosen: PlayerId | undefined, clockwise: boolean, rng: Rng): Turn | null {
  const present = s.players.filter((p) => p.connected)
  const player = chosen ? present.find((p) => p.id === chosen) : present[Math.floor(rng() * present.length)]
  return player ? { player: player.id, clockwise } : null
}

/** One card per round to each player who is here. Returns null if there aren't enough. */
function deal(s: GameState, count: number): GameState | null {
  const seated = s.players.filter((p) => p.connected).map((p) => p.id)
  if (s.deck.length < count * seated.length) return null
  const deck = [...s.deck]
  const hands = { ...s.hands }
  for (let round = 0; round < count; round++) {
    for (const id of seated) hands[id] = [...hands[id], deck.pop()!]
  }
  return { ...s, deck, hands }
}

/** Returns null if there is no seat for them. */
function join(s: GameState, id: PlayerId, name: string): GameState | null {
  if (s.players.some((p) => p.id === id)) return updatePlayer(s, id, { name, connected: true })

  const seat = freeSeat(s.players.map((p) => p.seat))
  if (seat !== null) return sit(s, { id, name, seat, connected: true })

  // Full. Someone absent keeps their seat only while they have something to come back to.
  const absent = s.players.find((p) => !p.connected && cardsOf(s, p.id).length === 0 && !hasTokens(p) && !p.rings?.length)
  if (!absent) return null
  return sit(standUp(s, absent.id), { id, name, seat: absent.seat, connected: true })
}

function sit(s: GameState, player: Player): GameState {
  return { ...s, players: [...s.players, player], hands: { ...s.hands, [player.id]: [] } }
}

/** For rooms saved before seats existed. Returns the same object if there is nothing to do. */
export function assignSeats(s: GameState): GameState {
  if (s.players.every((p) => p.seat !== undefined)) return s
  return { ...s, players: s.players.map((p, i) => ({ ...p, seat: p.seat ?? i })) }
}

/** What stays on the table when they leave for good: their hand and their barriers. */
const cardsOf = (s: GameState, id: PlayerId) => [...s.hands[id], ...(s.barriers?.[id] ?? [])]

function standUp(s: GameState, id: PlayerId): GameState {
  const { [id]: _, ...hands } = s.hands
  const { [id]: __, ...barriers } = s.barriers ?? {}
  const turn = turnWithout(s.players, s.turn, id)
  return { ...s, hands, barriers, turn, players: s.players.filter((p) => p.id !== id) }
}

/** Leaving for good, unlike leave(). Their cards stay on the table, face down: they are still secret. */
function giveUpSeat(s: GameState, id: PlayerId): GameState {
  const state = putBack(s, id, s.peeks?.[id] ?? [], [])
  const { seat } = s.players.find((p) => p.id === id)!
  const table = [...state.table]
  for (const cardId of cardsOf(s, id)) {
    table.push({ id: cardId, ...playPosition(seat, table), faceUp: false, rotation: 0 })
  }
  return standUp({ ...state, table }, id)
}

/** Disconnected, maybe only for a moment: they keep their seat and their hand. */
function leave(s: GameState, id: PlayerId): GameState {
  // Nobody else could give back the cards they were looking at.
  const state = putBack(s, id, s.peeks?.[id] ?? [], [])
  return updatePlayer(state, id, { connected: false, searchingDeck: false })
}

/**
 * Everyone marked as connected who isn't in `present` leaves. For when the server stopped
 * without seeing them go. Returns the same object if nobody is missing.
 */
export function dropMissing(s: GameState, present: ReadonlySet<PlayerId>): GameState {
  const missing = s.players.filter((p) => p.connected && !present.has(p.id))
  if (missing.length === 0) return s
  return { ...endStaleShows(missing.reduce((state, p) => leave(state, p.id), s)), version: s.version + 1 }
}

function updatePlayer(s: GameState, id: PlayerId, patch: Partial<Player>): GameState {
  return { ...s, players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) }
}

const ringsOf = (s: GameState, id: PlayerId): Ring[] => s.players.find((p) => p.id === id)?.rings ?? []
const ringsInPlay = (s: GameState): Ring[] => s.players.flatMap((p) => p.rings ?? [])

/** Puts something else, or nothing, in the place of one of my rings. */
function replaceRing(s: GameState, id: PlayerId, kind: RingKind, replacement: (ring: Ring) => Ring[] | null): ActionResult {
  const mine = ringsOf(s, id)
  const ring = mine.find((r) => r.kind === kind)
  if (!ring) return fail('Ya no tenés ese anillo')
  const rings = replacement(ring)
  if (!rings) return fail('No quedan anillos')
  return { ok: true, state: updatePlayer(s, id, { rings: mine.flatMap((r) => (r.kind === kind ? rings : [r])) }) }
}

const myTokens = (s: GameState, id: PlayerId) => tokensOf(s.players.find((p) => p.id === id)!)

function addTokens(s: GameState, id: PlayerId, change: Partial<Record<Token, number>>): GameState {
  const { orb, gem } = myTokens(s, id)
  return updatePlayer(s, id, { tokens: { orb: orb + (change.orb ?? 0), gem: gem + (change.gem ?? 0) } })
}

function updateTableCard(
  s: GameState,
  cardId: CardId,
  update: (c: TableCard) => TableCard,
): ActionResult {
  if (!s.table.some((c) => c.id === cardId)) return fail('Esa carta ya no está en la mesa')
  return { ok: true, state: { ...s, table: s.table.map((c) => (c.id === cardId ? update(c) : c)) } }
}

/** Ends a player's look at the deck. Both lists are in draw order. */
function putBack(s: GameState, actor: PlayerId, top: CardId[], bottom: CardId[]): GameState {
  const { [actor]: _, ...peeks } = s.peeks ?? {}
  // The top of the deck is the END of the array, so draw order is reversed.
  return { ...s, deck: [...bottom.toReversed(), ...s.deck, ...top.toReversed()], peeks }
}

function endShow(s: GameState, owner: PlayerId): GameState {
  const { [owner]: _, ...shows } = s.shows ?? {}
  return { ...s, shows }
}

/**
 * Runs after every action, so no action has to remember it: a card that left the hand is no
 * longer shown (nor if it comes back later), and it all ends when either player is away.
 */
function endStaleShows(s: GameState): GameState {
  if (!s.shows) return s
  const present = (id: PlayerId) => s.players.some((p) => p.id === id && p.connected)
  const shows: GameState['shows'] = {}
  for (const [owner, { to, cardIds }] of Object.entries(s.shows)) {
    const left = cardIds.filter((id) => s.hands[owner]?.includes(id))
    if (left.length > 0 && present(owner) && present(to)) shows[owner] = { to, cardIds: left }
  }
  return { ...s, shows }
}

/** The same for the instants: once out of the hand, a card is a normal one, even if it comes back. */
function forgetInstants(s: GameState): GameState {
  if (!s.instants) return s
  const left = Object.entries(s.instants)
    .map(([id, cards]) => [id, cards.filter((c) => s.hands[id]?.includes(c))] as const)
    .filter(([, cards]) => cards.length > 0)
  return { ...s, instants: left.length > 0 ? Object.fromEntries(left) : undefined }
}

export const isInstant = (s: GameState, id: PlayerId, cardId: CardId) => !!s.instants?.[id]?.includes(cardId)

export function isSearchingDeck(s: GameState, id: PlayerId): boolean {
  return s.players.some((p) => p.id === id && p.searchingDeck)
}

type Zone = 'hand' | 'table' | 'discard' | 'deck'

/**
 * Removes a card from the first allowed zone that holds it.
 * 'hand' means the ACTOR's hand only — you can never take from someone else's.
 * 'deck' only works while the actor is searching it: otherwise a client could
 * pull out hidden cards by guessing ids.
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
  if (zones.includes('deck') && isSearchingDeck(s, actor) && s.deck.includes(cardId)) {
    return { ...s, deck: without(s.deck, cardId) }
  }
  return null
}

/** For a card that was already taken from where it was. */
function putOnDiscard(s: GameState, actor: PlayerId, cardId: CardId, how: DiscardedHow, instant = false): GameState {
  const lastMove = { ...signature(s, actor), kind: s.cards[cardId], how, ...(instant && { instant }) }
  return { ...s, discard: [...s.discard, cardId], lastMove }
}

/** Who made a LastMove, and when. */
function signature(s: GameState, actor: PlayerId) {
  const name = s.players.find((p) => p.id === actor)?.name ?? ''
  return { player: actor, name, version: s.version + 1 } // see bump()
}

function without<T>(list: readonly T[], item: T): T[] {
  return list.filter((x) => x !== item)
}
