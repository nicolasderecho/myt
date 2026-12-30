/** Places at the table. A seat is a number from 0 to MAX_PLAYERS - 1. */
export const MAX_PLAYERS = 4

/** The first seat nobody has, or null if the table is full. */
export function freeSeat(taken: readonly number[]): number | null {
  for (let seat = 0; seat < MAX_PLAYERS; seat++) if (!taken.includes(seat)) return seat
  return null
}
