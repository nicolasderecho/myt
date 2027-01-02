/**
 * Undoing the last action, for the few that can't be undone by hand. See docs/architecture.md, §47.
 *
 * Most change the deck, and that gives one simple rule: an undo is possible while the deck is
 * exactly as the action left it. Then the cards that it put there are still there, so taking them
 * back can't lose or repeat any, whatever happened in the rest of the table meanwhile.
 *
 * The rule is checked when it is needed, instead of forgetting the undo when the deck changes:
 * there are many ways to change it, and a new one can't be forgotten.
 *
 * Two move no cards. The beer can be undone until another game starts. The power of the Anillo de Energía,
 * while none of its cards was used: otherwise a power half spent would come back whole.
 */
import type { CardId, GameState, PlayerId, TableCard } from './game'
import type { ClientAction } from './protocol'
import { RING_LABELS } from './rings'
import type { Turn } from './turns'

export const UNDOABLE = ['recycleDiscard', 'shuffle', 'addBarrier', 'returnToDeck', 'drinkBeer', 'useEnergy'] as const
export type Undoable = (typeof UNDOABLE)[number]

/** As in the menus where they were chosen. The button of a ring only says "Usar poder", so its name is clearer. */
export const UNDOABLE_LABELS: Record<Undoable, string> = {
  recycleDiscard: 'Barajar y mandar al mazo',
  shuffle: 'Barajar',
  addBarrier: 'Agregar barrera',
  returnToDeck: 'Abajo del mazo',
  drinkBeer: 'Tomar cerveza',
  useEnergy: RING_LABELS.energia,
}

/** Secret: it has the order of the deck. A player is only told that they can undo, by viewFor(). */
export type Undo = { player: PlayerId } & (DeckUndo | BeerUndo | EnergyUndo)

interface BeerUndo {
  action: 'drinkBeer'
  /** Winning ends it. */
  turn?: Turn
}

interface EnergyUndo {
  action: 'useEnergy'
  cardIds: CardId[]
}

interface DeckUndo {
  action: Exclude<Undoable, 'drinkBeer' | 'useEnergy'>
  deckBefore: CardId[]
  deckAfter: CardId[]
  /** recycleDiscard: the pile as it was. */
  discard?: CardId[]
  /** addBarrier: the ones that player had. Absent if they had none, which is not the same as zero. */
  barriers?: CardId[]
  /** returnToDeck: where the card was. Absent if it was already in the deck. */
  from?: { zone: 'hand' | 'discard'; cardId: CardId; index: number } | { zone: 'table'; card: TableCard; index: number }
}

/** What is needed to undo an action that took the game from `before` to `after`, or null if it isn't one of those. */
export function undoFor(before: GameState, after: GameState, player: PlayerId, action: ClientAction): Undo | null {
  const common = { player, deckBefore: before.deck, deckAfter: after.deck }
  switch (action.type) {
    case 'shuffle':
      return { ...common, action: action.type }
    case 'recycleDiscard':
      return { ...common, action: action.type, discard: before.discard }
    case 'addBarrier':
      return { ...common, action: action.type, barriers: before.barriers?.[player] }
    case 'returnToDeck':
      // From the top, drawing it again is enough.
      if (action.position === 'top') return null
      return { ...common, action: action.type, from: placeOf(before, player, action.cardId) }
    case 'drinkBeer':
      return { action: action.type, player, turn: before.turn }
    case 'useEnergy':
      return { action: action.type, player, cardIds: action.cardIds }
    default:
      return null
  }
}

function placeOf(s: GameState, player: PlayerId, cardId: CardId): DeckUndo['from'] {
  const inHand = s.hands[player].indexOf(cardId)
  if (inHand >= 0) return { zone: 'hand', cardId, index: inHand }
  const onTable = s.table.findIndex((c) => c.id === cardId)
  if (onTable >= 0) return { zone: 'table', card: s.table[onTable], index: onTable }
  const discarded = s.discard.indexOf(cardId)
  if (discarded >= 0) return { zone: 'discard', cardId, index: discarded }
}

/** What this player can undo now, if anything. */
export function undoOf(s: GameState, player: PlayerId): Undo | null {
  const { undo } = s
  if (undo?.player !== player) return null
  if (undo.action === 'drinkBeer') return undo // a new game forgets it, see gather()
  if (undo.action === 'useEnergy') {
    // It can also be taken back in the dialog of the rings, or the ring can be gone.
    const isSpent = s.players.find((p) => p.id === player)?.rings?.some((r) => r.kind === 'energia' && r.used)
    // A card stops being an instant when it leaves the hand, so all of them are still there.
    return isSpent && sameCards(s.instants?.[player] ?? [], undo.cardIds) ? undo : null
  }
  if (!sameCards(s.deck, undo.deckAfter)) return null
  // The only one that puts a card outside the deck, so it has to be still there too.
  if (undo.action === 'addBarrier') {
    const added = undo.deckBefore.at(-1)!
    if (!sameCards(s.barriers?.[player] ?? [], [added, ...(undo.barriers ?? [])])) return null
  }
  return undo
}

/** Only for what undoOf() returned for this same state. */
export function applyUndo(s: GameState, undo: Undo): GameState {
  if (undo.action === 'drinkBeer') {
    // Whoever had the turn may have left since. Then nobody has it, until someone uses "Asignar turno".
    const turn = s.players.some((p) => p.id === undo.turn?.player) ? undo.turn : undefined
    return { ...s, winner: undefined, turn, undo: undefined }
  }
  if (undo.action === 'useEnergy') {
    const { [undo.player]: _, ...instants } = s.instants ?? {}
    const players = s.players.map((p) =>
      p.id === undo.player ? { ...p, rings: p.rings?.map((r) => (r.kind === 'energia' ? { ...r, used: undefined } : r)) } : p,
    )
    return { ...s, instants, players, undo: undefined }
  }
  const state = { ...s, deck: undo.deckBefore, undo: undefined }
  switch (undo.action) {
    case 'shuffle':
      return state
    case 'recycleDiscard':
      // What was discarded since then stays on top.
      return { ...state, discard: [...undo.discard!, ...s.discard] }
    case 'addBarrier': {
      const { [undo.player]: _, ...others } = s.barriers ?? {}
      return { ...state, barriers: undo.barriers ? { ...others, [undo.player]: undo.barriers } : others }
    }
    case 'returnToDeck': {
      const { from } = undo
      if (!from) return state
      // If there are fewer cards now, toSpliced() puts it at the end.
      if (from.zone === 'table') return { ...state, table: s.table.toSpliced(from.index, 0, from.card) }
      if (from.zone === 'discard') return { ...state, discard: s.discard.toSpliced(from.index, 0, from.cardId) }
      const hand = s.hands[undo.player].toSpliced(from.index, 0, from.cardId)
      return { ...state, hands: { ...s.hands, [undo.player]: hand } }
    }
  }
}

const sameCards = (a: CardId[], b: CardId[]) => a.length === b.length && a.every((id, i) => id === b[i])
