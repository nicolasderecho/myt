/** Orbs and gems: the supply to ask for them. How many each player has is in PlayerCorners. See docs/architecture.md, §34. */
import { TOKENS, type Token } from '../shared/tokens'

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
