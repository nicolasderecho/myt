/**
 * Flies cards between a hand (mine, or the name or corner of another player) and the deck, discard pile
 * or table, in both directions. Also from the table to the discard pile, and orbs and gems
 * between their supply and the counts of a player.
 *
 * The flying card is a throwaway <img> outside React, moved with the Web
 * Animations API. It is decoration that nothing depends on, so it needs no state
 * and no re-renders, and `transform` animations are cheap on slow devices.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { cardImage, type CardKind, type GameId } from '../shared/cards'
import type { CardId, PlayerId } from '../shared/game'
import { seenFrom } from '../shared/seats'
import type { Token } from '../shared/tokens'
import { mySeat, type PlayerView, type TableCardView } from '../shared/view'
import { cardsPutDown, type PutDown } from './plays'
import { cardsTaken, type Take } from './takes'
import { tokensMoved, type TokenMove } from './tokenMoves'
import { tokenImage } from './Tokens'

/** A card that goes far takes this long... */
const MAX_FLIGHT_MS = 330
/** ...and a nearby one less, but enough for everyone to notice it. */
const MIN_FLIGHT_MS = 200
/** Between one card and the next when several are taken at once... */
const STAGGER_MS = 55
/** ...but all of them leave within this time, however many there are. */
const MAX_STAGGER_MS = 420

interface Spot {
  /** Center, in screen pixels. */
  x: number
  y: number
  width: number
}

/** `root` is the game screen, where the piles, the players and my hand are. */
export function useCardFlights(view: PlayerView, root: RefObject<HTMLElement | null>) {
  const previous = useRef(view)
  /** Where my cards were when I played them. By the time they move, they are gone from my hand. */
  const origins = useRef(new Map<CardId, Spot>())

  // A layout effect runs before the browser paints, so a card that just entered my
  // hand can be hidden until it "arrives" without showing for a frame.
  useLayoutEffect(() => {
    const takes = cardsTaken(previous.current, view)
    const puts = cardsPutDown(previous.current, view)
    const tokens = tokensMoved(previous.current, view)
    previous.current = view
    if (!root.current || !canAnimate()) return
    const { game = 'base' } = view

    for (const put of puts) {
      const flight = putDownFlight(root.current, put, view, origins.current.get(put.cardId))
      origins.current.delete(put.cardId)
      if (flight) fly(flight, game)
    }
    const stagger = Math.min(STAGGER_MS, MAX_STAGGER_MS / takes.length)
    for (const [i, take] of takes.entries()) {
      const flight = takeFlight(root.current, take, view.me, mySeat(view))
      if (flight) fly(flight, game, i * stagger)
    }
    for (const [i, move] of tokens.entries()) {
      const flight = tokenFlight(root.current, move)
      if (flight) fly(flight, game, i * STAGGER_MS)
    }
  }, [view, root])

  /**
   * Call it just before playing or discarding a card of my hand with a button. A card I drag
   * needs no flight, since I have already carried it there: without this call it has none.
   */
  return function leavesMyHand(cardId: CardId) {
    const spot = root.current && handSpot(root.current, cardId)
    if (spot) origins.current.set(cardId, spot)
  }
}

/**
 * Time in proportion to distance, so nearby cards don't look slower than far ones.
 * Distance counts relative to the screen: half its diagonal or more takes the maximum.
 */
export function flightMs(distance: number, screenDiagonal: number) {
  const ms = (MAX_FLIGHT_MS * distance) / (screenDiagonal / 2)
  return Math.min(MAX_FLIGHT_MS, Math.max(MIN_FLIGHT_MS, ms))
}

function canAnimate() {
  return (
    'animate' in Element.prototype && // not in jsdom
    !document.hidden &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

interface Flight {
  from: Spot
  /** `card`: the real one, already there. Hidden until the flying one arrives. */
  to: Spot & { card?: Element }
  /** What the flying card shows. Without it, the back. */
  kind?: CardKind
  /** An orb or a gem instead of a card. */
  token?: Token
  /** Degrees at the start. It always lands straight. */
  turn?: number
}

function fly({ from, to, kind, token, turn = 0 }: Flight, game: GameId, delay = 0) {
  const img = document.createElement('img')
  img.className = token ? 'card-flight token-flight' : 'card-flight'
  img.src = token ? tokenImage(token) : cardImage(kind, game)
  img.alt = '' // decorative: the counts and my hand already say it
  img.style.left = `${from.x}px`
  img.style.top = `${from.y}px`
  img.style.width = `${from.width}px`
  document.body.append(img)
  // A popover is drawn in the browser's top layer. Without that, the search dialog
  // would cover the flight of a card taken from it.
  if ('showPopover' in img) {
    img.popover = 'manual'
    img.showPopover()
  }

  const duration = flightMs(Math.hypot(to.x - from.x, to.y - from.y), Math.hypot(innerWidth, innerHeight))
  const move = `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.width / from.width})`
  const flight = img.animate(
    [
      { transform: `translate(-50%, -50%) rotate(${turn}deg)` },
      { transform: `translate(-50%, -50%) ${move}` },
    ],
    { duration, delay, easing: 'ease-in-out', fill: 'both' },
  )
  flight.onfinish = flight.oncancel = () => img.remove()

  to.card?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay + duration })
}

/** To a hand, or to the barriers of a player. */
function takeFlight(root: HTMLElement, take: Take, me: PlayerId, seat: number): Flight | null {
  const from =
    take.from === 'table'
      ? tableSpot(root, take.card, seat)
      : take.from === 'hand'
        ? take.of === me
          ? myHandSpot(root)
          : playerSpot(root, take.of)
        : take.from === 'barrier'
          ? barrierSpot(root, take.by)
          : pileSpot(root, take.from)
  const to =
    'to' in take
      ? barrierSpot(root, take.by)
      : take.cardId
        ? handSpot(root, take.cardId)
        : playerSpot(root, take.by)
  if (!from || !to) return null
  return {
    from,
    to,
    kind: 'kind' in take ? take.kind : undefined,
    turn: take.from === 'table' ? take.card.rotation : 0,
  }
}

/** To the table or the discard pile. `origin`: where my card was, if I didn't drag it. */
function putDownFlight(root: HTMLElement, put: PutDown, view: PlayerView, origin?: Spot): Flight | null {
  const from =
    put.from === 'table'
      ? tableSpot(root, put.card, mySeat(view))
      : put.by === view.me
        ? origin
        : playerSpot(root, put.by)
  const card = root.querySelector(
    put.to === 'table' ? `.table [data-card-id="${put.cardId}"]` : '[data-pile="discard"] .pile-top',
  )
  if (!from || !card) return null
  return { from, to: { ...spotOf(card), card }, kind: put.kind, turn: put.from === 'table' ? put.card.rotation : 0 }
}

/** Between the supply and the counts of a player. */
function tokenFlight(root: HTMLElement, { playerId, token, gained }: TokenMove): Flight | null {
  const supply = root.querySelector(`[data-supply="${token}"] img`)
  const count = root.querySelector(`[data-tokens-of="${playerId}"] [data-token="${token}"] img`)
  if (!supply || !count) return null
  const [from, to] = gained ? [supply, count] : [count, supply]
  return { from: spotOf(from), to: spotOf(to), token }
}

// --- Places on the screen ---

function pileSpot(root: HTMLElement, pile: 'deck' | 'discard'): Spot | null {
  const element = root.querySelector(`[data-pile="${pile}"] .pile-cards`)
  return element && spotOf(element)
}

/** Where a card was on the table. It is gone from the page, but we know its position. */
function tableSpot(root: HTMLElement, card: TableCardView, seat: number): Spot | null {
  const table = root.querySelector('.table')?.getBoundingClientRect()
  const pile = pileSpot(root, 'deck') // every card on the board is as wide as a pile
  if (!table || !pile) return null
  const { x, y } = seenFrom(seat, card)
  return { x: table.left + x * table.width, y: table.top + y * table.height, width: pile.width }
}

function handSpot(root: HTMLElement, cardId: CardId): (Spot & { card: Element }) | null {
  const card = root.querySelector(`.hand [data-card-id="${cardId}"]`)
  return card && { ...visibleSpot(card, '.hand'), card }
}

/** For a card someone kept from my hand: it is already gone, so there is no exact place. */
function myHandSpot(root: HTMLElement): Spot | null {
  const hand = root.querySelector('.hand')
  const pile = pileSpot(root, 'deck')
  return hand && pile && { ...spotOf(hand), width: pile.width }
}

/** The padlock in their corner. */
function barrierSpot(root: HTMLElement, id: PlayerId): Spot | null {
  const lock = root.querySelector(`[data-barriers-of="${id}"] img`)
  return lock && spotOf(lock)
}

function playerSpot(root: HTMLElement, id: PlayerId): Spot | null {
  const player = root.querySelector(`[data-player-id="${id}"]`)
  if (!player) {
    // The row of players is hidden: how many cards they hold, in their corner of the table.
    const hand = root.querySelector(`[data-hand-of="${id}"] img`)
    return hand && spotOf(hand)
  }
  // About the height of the name, so the card seems to go into it, or come out of it.
  return { ...visibleSpot(player, '.players'), width: player.clientHeight }
}

function spotOf(element: Element): Spot {
  const r = element.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width }
}

/** The hand and the list of players scroll sideways. Fly to the edge if it's out of view. */
function visibleSpot(element: Element, scroller: string): Spot {
  const spot = spotOf(element)
  const area = element.closest(scroller)?.getBoundingClientRect()
  return area ? { ...spot, x: Math.min(area.right, Math.max(area.left, spot.x)) } : spot
}
