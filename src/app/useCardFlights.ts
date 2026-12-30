/**
 * Flies a card from the deck, discard pile or table to the hand it went to: my
 * hand, or the player's name for everyone else's.
 *
 * The flying card is a throwaway <img> outside React, moved with the Web
 * Animations API. It is decoration that nothing depends on, so it needs no state
 * and no re-renders, and `transform` animations are cheap on slow devices.
 */
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { cardImage } from '../shared/cards'
import { seenFrom } from '../shared/seats'
import { mySeat, type PlayerView } from '../shared/view'
import { cardsTaken, type Take } from './takes'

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

  // A layout effect runs before the browser paints, so a card that just entered my
  // hand can be hidden until it "arrives" without showing for a frame.
  useLayoutEffect(() => {
    const takes = cardsTaken(previous.current, view)
    previous.current = view
    if (!root.current || takes.length === 0 || !canAnimate()) return
    const stagger = Math.min(STAGGER_MS, MAX_STAGGER_MS / takes.length)
    for (const [i, take] of takes.entries()) fly(root.current, take, i * stagger, mySeat(view))
  }, [view, root])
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

function fly(root: HTMLElement, take: Take, delay: number, seat: number) {
  const from = startOf(root, take, seat)
  const to = endOf(root, take)
  if (!from || !to) return

  const img = document.createElement('img')
  img.className = 'card-flight'
  img.src = cardImage(take.from === 'deck' ? null : take.kind)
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
  const turn = take.from === 'table' ? take.card.rotation : 0
  const move = `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.width / from.width})`
  const flight = img.animate(
    [
      { transform: `translate(-50%, -50%) rotate(${turn}deg)` },
      { transform: `translate(-50%, -50%) ${move}` },
    ],
    { duration, delay, easing: 'ease-in-out', fill: 'both' },
  )
  flight.onfinish = flight.oncancel = () => img.remove()

  // My card is already in my hand: hide it until the flying one gets there.
  to.card?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay + duration })
}

function startOf(root: HTMLElement, take: Take, seat: number): Spot | null {
  // Every card on the board is as wide as a pile.
  const pile = root.querySelector(`[data-pile="${take.from === 'discard' ? 'discard' : 'deck'}"] .pile-cards`)
  if (!pile) return null
  const spot = spotOf(pile)
  if (take.from !== 'table') return spot
  // The card is gone from the page, but we know where it was.
  const table = root.querySelector('.table')?.getBoundingClientRect()
  if (!table) return null
  const { x, y } = seenFrom(seat, take.card)
  return { x: table.left + x * table.width, y: table.top + y * table.height, width: spot.width }
}

function endOf(root: HTMLElement, take: Take): (Spot & { card?: Element }) | null {
  if (take.cardId) {
    const card = root.querySelector(`.hand [data-card-id="${take.cardId}"]`)
    return card && { ...visibleSpot(card, '.hand'), card }
  }
  const player = root.querySelector(`[data-player-id="${take.by}"]`)
  // Shrink to about the height of the name, so it seems to go into it.
  return player && { ...visibleSpot(player, '.players'), width: player.clientHeight }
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
