/**
 * Optimistic updates: guess my own view after an action, without the server.
 *
 * It works on the *view*, not the GameState, because the view is all the
 * client has. Only these are predicted: drags (they are what looks broken when a card
 * waits for the server), rotating (a key pressed several times in a row must feel
 * immediate), red gems and counters (so "−" can't be pressed once too often), passing the turn, hiding "Deshacer", and returning cards to the deck or ending a search or a showing, to close the dialog at once
 * (the F, E and R keys don't work while one is open). Anything that
 * can't be known here (what a shuffle does, what a face-down card is) returns the same
 * view, and simply waits.
 */
import { lifeGemsOf } from './cards'
import type { PlayerId } from './game'
import type { ClientAction } from './protocol'
import { canPass, passTurn } from './turns'
import type { PlayerView, TableCardView } from './view'

export function predict(view: PlayerView, action: ClientAction): PlayerView {
  switch (action.type) {
    case 'move': {
      const card = view.table.find((c) => c.id === action.cardId)
      if (!card) return view
      const moved = { ...card, x: action.x, y: action.y }
      return { ...view, table: [...view.table.filter((c) => c !== card), moved] }
    }

    case 'rotate': {
      const { cardId, by } = action
      if (!view.table.some((c) => c.id === cardId)) return view
      return {
        ...view,
        table: view.table.map((c) => (c.id === cardId ? { ...c, rotation: c.rotation + by } : c)),
      }
    }

    case 'changeLifeGems': {
      const card = view.table.find((c) => c.id === action.cardId)
      if (!card?.kind) return view
      const lifeGems = lifeGemsOf(card.kind, card) + action.by
      if (lifeGems < 0) return view
      return { ...view, table: view.table.map((c) => (c === card ? { ...c, lifeGems } : c)) }
    }

    case 'changeCounter': {
      const card = view.table.find((c) => c.id === action.cardId)
      const counter = (card?.counter ?? 0) + action.by
      if (!card?.kind || counter < 0) return view
      return { ...view, table: view.table.map((c) => (c === card ? { ...c, counter } : c)) }
    }

    case 'play': {
      const { cardId, x, y, faceUp } = action
      const card = [...view.hand, ...view.discard].find((c) => c.id === cardId)
      if (!card) return view
      const played: TableCardView = { id: cardId, x, y, faceUp, rotation: 0 }
      if (faceUp) played.kind = card.kind
      const hand = view.hand.filter((c) => c !== card)
      return {
        ...view,
        hand,
        discard: view.discard.filter((c) => c !== card),
        table: [...view.table, played],
        players: view.players.map((p) => (p.id === view.me ? { ...p, handCount: hand.length } : p)),
      }
    }

    case 'playFromDeck': {
      if (view.deckCount === 0) return view
      // We can't know the real id, so use a stand-in until the server's view arrives.
      const card: TableCardView = {
        id: `deck-${view.deckCount}`,
        x: action.x,
        y: action.y,
        faceUp: false,
        rotation: 0,
        provisional: true,
      }
      return { ...view, deckCount: view.deckCount - 1, table: [...view.table, card] }
    }

    case 'moveInHand': {
      const card = view.hand.find((c) => c.id === action.cardId)
      if (!card) return view
      const hand = view.hand.filter((c) => c !== card)
      hand.splice(action.index, 0, card)
      return { ...view, hand }
    }

    case 'returnPeeked': {
      if (!view.peek) return view
      const { peek, ...rest } = view
      return {
        ...rest,
        deckCount: view.deckCount + peek.length,
        players: view.players.map((p) => {
          if (p.id !== view.me) return p
          const { peekCount: _, ...me } = p
          return me
        }),
      }
    }

    case 'searchDeck': {
      // Opening has to wait: the cards of the deck are secret.
      if (action.open || !view.deckSearch) return view
      const { deckSearch: _, ...rest } = view
      return {
        ...rest,
        players: view.players.map((p) => (p.id === view.me ? { ...p, searchingDeck: false } : p)),
      }
    }

    // Or a double click would send it twice, and the second one is an error.
    case 'pass': {
      if (view.turn?.player !== action.player || !canPass(view.players, view.turn, view.me)) return view
      return { ...view, turn: passTurn(view.players, view.turn) }
    }

    // Only the button, for the same reason. What the deck was like is secret.
    case 'undo': {
      const { canUndo: _, ...rest } = view
      return rest
    }

    case 'stopShowing':
      return endShow(view, action.owner)

    case 'takeShown': {
      // Only the end of it. The card waits for the server, as every card that enters a hand,
      // because its flight starts when the server's view arrives (see useCardFlights.ts).
      const show = view.shown?.find((s) => s.cards.some((c) => c.id === action.cardId))
      return show ? endShow(view, show.from) : view
    }

    default:
      return view
  }
}

function endShow(view: PlayerView, owner: PlayerId): PlayerView {
  if (!view.players.some((p) => p.id === owner && p.showing)) return view
  const { shown, ...rest } = view
  const others = shown?.filter((s) => s.from !== owner) ?? []
  return {
    ...rest,
    ...(others.length > 0 && { shown: others }),
    players: view.players.map((p) => {
      if (p.id !== owner) return p
      const { showing: _, ...player } = p
      return player
    }),
  }
}
