/** How table cards turn. Positive degrees go to the right (clockwise), as in CSS. */

/** One press of a key or button. It divides 90, so a card can always be straightened. */
export const ROTATION_STEP = 15

/** How much to turn from this angle to reach the next right angle, to the right. */
export function toNextRightAngle(rotation: number) {
  // In JS the remainder of a negative number is negative, so bring it back to 0..89.
  const past = ((rotation % 90) + 90) % 90
  return 90 - past
}
