/** Orbs and gems. The app only counts them: the players decide when they are won, paid or lost. */
export const TOKENS = ['orb', 'gem'] as const
export type Token = (typeof TOKENS)[number]
export type Tokens = Record<Token, number>

export const ORBS_PER_GEM = 3
export const GEMS_PER_BARRIER = 3
export const GEMS_PER_BEER = 3

/** `tokens` is absent for players who have never had any, and in rooms saved before they existed. */
export const tokensOf = (player?: { tokens?: Tokens }): Tokens => player?.tokens ?? { orb: 0, gem: 0 }

export function hasTokens(player?: { tokens?: Tokens }): boolean {
  const { orb, gem } = tokensOf(player)
  return orb > 0 || gem > 0
}
