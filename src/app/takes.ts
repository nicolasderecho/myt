/**
 * Works out which cards just entered someone's hand, and from where, by
 * comparing my view before and after an action.
 *
 * No server message is needed: my view already holds everything I may know, so
 * this can't leak anything either. (See docs/architecture.md, §17.)
 */
import type { CardKind } from '../shared/cards'
import type { CardId, PlayerId } from '../shared/game'
import type { PlayerView, TableCardView } from '../shared/view'

export type Take = {
  by: PlayerId
  /** Only for my own cards: I'm not told what others hold. */
  cardId?: CardId
} & (
  /** To their hand, or to their barriers. */
  | { from: 'deck'; to?: 'barrier' }
  /** One of their own. */
  | { from: 'barrier' }
  /** `kind` only if I took it: Libros says that it needn't be shown. */
  | { from: 'discard'; kind?: CardKind }
  /** `kind` is absent if the card was face down. */
  | { from: 'table'; card: TableCardView; kind?: CardKind }
  /** Kept by a player it was shown to. `kind` only if it's mine now, or was. */
  | { from: 'hand'; of: PlayerId; kind?: CardKind }
)

export function cardsTaken(before: PlayerView, after: PlayerView): Take[] {
  // One action = one version. With a gap (I was reconnecting) we can't tell what
  // happened, and with the same version it's only my own guess that changed.
  if (after.version !== before.version + 1) return []
  // Starting a game first gathers all the cards, so what everybody has now comes from the deck.
  if (after.gameNumber !== before.gameNumber) before = withoutCards(before)

  // Starting a game sets barriers aside too, but only the hands are shown being dealt.
  else {
    const added = after.players.find((p) => (p.barrierCount ?? 0) > barriersIn(before, p.id))
    if (added) return [{ by: added.id, from: 'deck', to: 'barrier' }]
  }

  const source = sourceOf(before, after)
  const myNewCards = after.hand.filter((c) => !before.hand.some((b) => b.id === c.id))
  const gains = after.players.map((p) => {
    const had = before.players.find((b) => b.id === p.id)?.handCount ?? 0
    return { by: p.id, count: p.handCount - had }
  })

  // One card per player and round, the way cards are dealt.
  const takes: Take[] = []
  const rounds = Math.max(0, ...gains.map((g) => g.count))
  for (let round = 0; round < rounds; round++) {
    for (const { by, count } of gains) {
      if (round >= count) continue
      const cardId = by === after.me ? myNewCards[round]?.id : undefined
      takes.push({ by, ...(cardId && { cardId }), ...source })
    }
  }
  return takes
}

const barriersIn = (view: PlayerView, id: PlayerId) => view.players.find((p) => p.id === id)?.barrierCount ?? 0

function withoutCards(view: PlayerView): PlayerView {
  return { ...view, hand: [], table: [], discard: [], players: view.players.map((p) => ({ ...p, handCount: 0 })) }
}

/** An action takes cards from one place only: the one that is missing a card. */
function sourceOf(before: PlayerView, after: PlayerView) {
  const broke = after.players.some((p) => barriersIn(before, p.id) > (p.barrierCount ?? 0))
  if (broke) return { from: 'barrier' } as const
  const loser = after.players.find((p) => before.players.some((b) => b.id === p.id && b.handCount > p.handCount))
  if (loser) {
    const card =
      before.hand.find((c) => !after.hand.some((a) => a.id === c.id)) ??
      after.hand.find((c) => !before.hand.some((b) => b.id === c.id))
    return { from: 'hand', of: loser.id, ...(card && { kind: card.kind }) } as const
  }
  // A provisional card disappears when it gets its real id. Nobody took it.
  const card = before.table.find((c) => !c.provisional && !after.table.some((a) => a.id === c.id))
  if (card) return { from: 'table', card, kind: card.kind } as const
  const discarded = before.discard.find((c) => !after.discard.some((a) => a.id === c.id))
  if (discarded) {
    const isMine = after.hand.some((c) => c.id === discarded.id)
    return { from: 'discard', ...(isMine && { kind: discarded.kind }) } as const
  }
  return { from: 'deck' } as const
}
