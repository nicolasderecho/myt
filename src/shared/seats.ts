/** Places at the table. A seat is a number from 0 to MAX_PLAYERS - 1. */
export const MAX_PLAYERS = 4

interface Point {
  x: number
  y: number
}

/** The first seat nobody has, or null if the table is full. */
export function freeSeat(taken: readonly number[]): number | null {
  for (let seat = 0; seat < MAX_PLAYERS; seat++) if (!taken.includes(seat)) return seat
  return null
}

/**
 * Each seat has a quarter of the table: this is its top left corner, in table coordinates.
 * The second player sits opposite the first. Only a guide: cards can go anywhere.
 */
const AREAS: readonly Point[] = [
  { x: 0, y: 0.5 },
  { x: 0, y: 0 },
  { x: 0.5, y: 0.5 },
  { x: 0.5, y: 0 },
]
export const AREA_SIZE = 0.5

/** The modulo is for old rooms, which could have more players. */
export const areaOf = (seat: number): Point => AREAS[seat % MAX_PLAYERS]

/**
 * Converts a position between the shared table and the screen of whoever sits in `seat`, in
 * either direction. Players at the top see the table flipped, so their area is next to their hand.
 */
export function seenFrom(seat: number, { x, y }: Point): Point {
  return { x, y: areaOf(seat).y === 0 ? 1 - y : y }
}

/** The top left corner of the area of `seat`, on the screen of whoever sits in `mySeat`. */
export function areaOnScreen(mySeat: number, seat: number): Point {
  const { x, y } = areaOf(seat)
  const half = AREA_SIZE / 2
  return { x, y: seenFrom(mySeat, { x, y: y + half }).y - half } // flip its center, not its corner
}

/** Places for cards in an area, from its corner. 3 × 2 cards fit side by side on a phone. */
const COLUMNS = [0.09, 0.25, 0.41]
/**
 * The row nearest to the middle of the table first: the player's name is at the edge. On a short
 * laptop screen a card is a third of the table high, so the rows overlap to stay in the area.
 */
const ROWS = { top: [0.33, 0.17], bottom: [0.17, 0.33] }

/** Where a card played with a button goes: the first gap in the player's area. */
export function playPosition(seat: number, table: readonly Point[]): Point {
  const area = areaOf(seat)
  const rows = area.y === 0 ? ROWS.top : ROWS.bottom
  const places = rows.flatMap((y) => COLUMNS.map((x) => ({ x: area.x + x, y: area.y + y })))
  const near = (p: Point) => table.some((c) => Math.abs(c.x - p.x) < 0.07 && Math.abs(c.y - p.y) < 0.09)
  const gap = places.find((p) => !near(p))
  if (gap) return gap

  // No gaps: go around again, a bit further each time, so every card can still be grabbed.
  const mine = table.filter(
    (c) => c.x >= area.x && c.x < area.x + AREA_SIZE && c.y >= area.y && c.y < area.y + AREA_SIZE,
  )
  const place = places[mine.length % places.length]
  const shift = 0.015 * (Math.floor(mine.length / places.length) % 5)
  return { x: place.x + shift, y: place.y + shift }
}
