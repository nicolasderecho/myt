/**
 * Projection of the full (secret) GameState into what ONE player may see.
 *
 * This is how hidden information works in an authoritative-server game: the
 * server holds the whole truth, and each client only ever receives its own
 * filtered view. Even a player poking at DevTools cannot see other hands or
 * the deck order, because that data never reaches their browser.
 */
import type { CardKind, GameId } from './cards'
import type { Ring } from './rings'
import type { Tokens } from './tokens'
import type { Turn } from './turns'
import { undoOf, type Undoable } from './undo'
import { isInstant, isSearchingDeck, type CardId, type GameState, type LastMove, type PlayerId } from './game'

export interface VisibleCard {
  id: CardId
  kind: CardKind
}

/** A card of my own hand. */
export interface HandCardView extends VisibleCard {
  /** The Anillo de Energía made it an instant. Only I know: a hand shown to others goes without it. */
  instant?: true
}

export interface TableCardView {
  id: CardId
  x: number
  y: number
  faceUp: boolean
  rotation: number
  /** Client only: a stand-in for a card whose real id hasn't arrived yet (see predict.ts). */
  provisional?: true
  /** Present only when the card is face up. */
  kind?: CardKind
  /** Also only then: it would say that a face-down card is an object. */
  lifeGems?: number
  /** Also only then, for the same reason. */
  counter?: number
}

export interface PlayerSummary {
  id: PlayerId
  name: string
  seat: number
  connected: boolean
  handCount: number
  /** How many cards of their hand are instants thanks to the Anillo de Energía. Public, but not which ones. */
  instantCount?: number
  /** Orbs and gems: public. Absent if they have never had any. */
  tokens?: Tokens
  /** Public too. Only in the expansion. */
  rings?: Ring[]
  /** Public on purpose: at a real table everyone sees you go through the deck. */
  searchingDeck?: boolean
  /** How many cards of the deck they are looking at. Public too, but not which ones. */
  peekCount?: number
  /** Barriers they still have to unlock. Absent if they weren't there when the game started. */
  barrierCount?: number
  /** They are showing cards of their hand to someone. Public too, but not which ones. */
  showing?: { to: PlayerId; count: number }
}

export interface PlayerView {
  me: PlayerId
  version: number
  /** Which art the cards have. Absent: the base game. */
  game?: GameId
  /** Changes when a new game starts. Absent before the first one. */
  gameNumber?: number
  /** Changes when cards are shuffled. Absent before the first time. */
  shuffles?: number
  /** Whose turn it is. Absent if no game is being played. */
  turn?: Turn
  /** What was last used, consumed or discarded. */
  lastMove?: LastMove
  /** What "Deshacer" would undo. Only for who did it, and while it is possible. */
  canUndo?: Undoable
  /** Absent until somebody wins. */
  winner?: { id: PlayerId; name: string }
  players: PlayerSummary[]
  hand: HandCardView[]
  deckCount: number
  /** The deck's cards in draw order (next one first). Present only while I am searching the deck. */
  deckSearch?: VisibleCard[]
  /** The cards I lifted off the deck to look at, in draw order. */
  peek?: VisibleCard[]
  /** Cards that other players are showing to me. Absent if nobody is. */
  shown?: { from: PlayerId; cards: VisibleCard[] }[]
  discard: VisibleCard[]
  table: TableCardView[]
}

export function mySeat(view: PlayerView): number {
  return view.players.find((p) => p.id === view.me)?.seat ?? 0
}

export function viewFor(s: GameState, me: PlayerId): PlayerView {
  const reveal = (id: CardId): VisibleCard => ({ id, kind: s.cards[id] })
  const shows = Object.entries(s.shows ?? {})
  const toMe = shows.filter(([, show]) => show.to === me)
  const undo = undoOf(s, me)
  return {
    me,
    version: s.version,
    game: s.game ?? 'base',
    ...(s.gameNumber && { gameNumber: s.gameNumber }),
    ...(s.shuffles && { shuffles: s.shuffles }),
    ...(s.turn && { turn: s.turn }),
    ...(s.lastMove && { lastMove: s.lastMove }),
    ...(undo && { canUndo: undo.action }), // nothing else of it: it has the order of the deck
    ...(s.winner && { winner: s.winner }),
    players: s.players.map((p) => ({
      ...p,
      handCount: s.hands[p.id]?.length ?? 0,
      ...(s.instants?.[p.id] && { instantCount: s.instants[p.id].length }),
      ...(s.peeks?.[p.id] && { peekCount: s.peeks[p.id].length }),
      ...(s.barriers?.[p.id] && { barrierCount: s.barriers[p.id].length }),
      ...(s.shows?.[p.id] && { showing: { to: s.shows[p.id].to, count: s.shows[p.id].cardIds.length } }),
    })),
    hand: (s.hands[me] ?? []).map((id) => ({ ...reveal(id), ...(isInstant(s, me, id) && { instant: true as const }) })),
    deckCount: s.deck.length,
    // The top of the deck is the END of the array, so reverse it to get draw order.
    ...(isSearchingDeck(s, me) && { deckSearch: s.deck.map(reveal).reverse() }),
    ...(s.peeks?.[me] && { peek: s.peeks[me].map(reveal) }),
    ...(toMe.length > 0 && {
      shown: toMe.map(([from, { cardIds }]) => ({ from, cards: cardIds.map(reveal) })),
    }),
    discard: s.discard.map(reveal),
    table: s.table.map(({ lifeGems, counter, ...c }) =>
      c.faceUp
        ? {
            ...c,
            kind: s.cards[c.id],
            ...(lifeGems !== undefined && { lifeGems }),
            ...(counter !== undefined && { counter }),
          }
        : c,
    ),
  }
}
