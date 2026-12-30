/**
 * The opposite of takes.ts: works out which cards were just put on the table or discarded, and
 * from where, by comparing my view before and after an action.
 */
import type { CardKind } from '../shared/cards'
import type { CardId, PlayerId } from '../shared/game'
import type { PlayerView, TableCardView } from '../shared/view'

export type PutDown = {
  cardId: CardId
  /** How it lands. Absent if face down. */
  kind?: CardKind
  to: 'table' | 'discard'
} & ({ from: 'hand'; by: PlayerId } | { from: 'table'; card: TableCardView })

/** Cards from the deck or the discard pile are left out. */
export function cardsPutDown(before: PlayerView, after: PlayerView): PutDown[] {
  const isNewIn = (pile: 'table' | 'discard') => (c: { id: CardId }) => !before[pile].some((b) => b.id === c.id)
  const landed = [
    ...after.table.filter(isNewIn('table')).map((c) => ({ cardId: c.id, kind: c.kind, to: 'table' as const })),
    ...after.discard.filter(isNewIn('discard')).map((c) => ({ cardId: c.id, kind: c.kind, to: 'discard' as const })),
  ]
  // One action = one version, as in cardsTaken(). Not needed for my own cards: I know which ones
  // I held, and they move before the server answers, when the version is still the same.
  const isNextVersion = after.version === before.version + 1

  return landed.flatMap((put): PutDown[] => {
    if (before.hand.some((c) => c.id === put.cardId)) return [{ ...put, from: 'hand', by: after.me }]
    if (!isNextVersion) return []
    const card = before.table.find((c) => c.id === put.cardId)
    if (card) return [{ ...put, from: 'table', card }]
    if (before.discard.some((c) => c.id === put.cardId)) return []
    const by = whoLostACard(before, after)
    return by ? [{ ...put, from: 'hand', by }] : []
  })
}

function whoLostACard(before: PlayerView, after: PlayerView): PlayerId | undefined {
  return after.players.find(
    (p) => p.id !== after.me && before.players.some((b) => b.id === p.id && b.handCount === p.handCount + 1),
  )?.id
}
