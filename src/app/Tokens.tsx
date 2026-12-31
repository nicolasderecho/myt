/** Orbs and gems: the supply to ask for them, and how many each player has. See docs/architecture.md, §34. */
import type { MouseEvent } from 'react'
import { AREA_SIZE, areaOnScreen } from '../shared/seats'
import { TOKENS, hasTokens, tokensOf, type Token } from '../shared/tokens'
import type { PlayerId } from '../shared/game'
import type { PlayerSummary } from '../shared/view'

export const tokenImage = (token: Token) => `/tokens/${token}.svg`

const ASK: Record<Token, string> = { orb: 'Pedir orbe', gem: 'Pedir gema' }

/** Next to the piles. There is no limit, so no count either. */
export function TokenSupply({ onAsk }: { onAsk: (token: Token) => void }) {
  return (
    <div className="token-supply">
      {TOKENS.map((token) => (
        <button key={token} data-supply={token} aria-label={ASK[token]} title={ASK[token]} onClick={() => onAsk(token)}>
          <img src={tokenImage(token)} alt="" draggable={false} />
        </button>
      ))}
    </div>
  )
}

interface CountsProps {
  players: PlayerSummary[]
  me: PlayerId
  /** Mine: it decides which side I see the table from. */
  seat: number
  /** Click on my own. Others can only be looked at. */
  onOpenMenu: (e: MouseEvent<HTMLElement>) => void
}

/**
 * A layer over the table, with the counts in each player's corner. Not inside the table: there
 * the cards, which have to be draggable anywhere, would cover them.
 */
export function TokenCounts({ players, me, seat, onOpenMenu }: CountsProps) {
  return (
    <div className="token-layer">
      {players.map((p) => {
        const { x, y } = areaOnScreen(seat, p.seat)
        const { orb, gem } = tokensOf(p)
        const counts = TOKENS.map((token) => (
          <span key={token} data-token={token} className="token-count">
            <img src={tokenImage(token)} alt="" draggable={false} />
            {tokensOf(p)[token]}
          </span>
        ))
        const common = { className: 'token-counts', 'data-tokens-of': p.id }
        return (
          <div
            key={p.id}
            className={`token-corner ${y === 0 ? 'top' : 'bottom'}`}
            style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${AREA_SIZE * 100}%`, height: `${AREA_SIZE * 100}%` }}
          >
            {p.id === me ? (
              <button
                {...common}
                aria-label={`Mis orbes y gemas: ${orb} y ${gem}`}
                aria-haspopup="menu"
                disabled={!hasTokens(p)}
                onClick={onOpenMenu}
              >
                {counts}
              </button>
            ) : (
              <div {...common} role="img" aria-label={`Orbes y gemas de ${p.name}: ${orb} y ${gem}`}>
                {counts}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
