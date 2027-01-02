/** Each player's corner of the table: name, what they are looking at, their rings, and how many cards, barriers, orbs and gems they have. */
import type { MouseEvent } from 'react'
import { AREA_SIZE, areaOnScreen } from '../shared/seats'
import { TOKENS, tokensOf } from '../shared/tokens'
import type { PlayerId } from '../shared/game'
import { RINGS_PER_PLAYER } from '../shared/rings'
import type { PlayerSummary } from '../shared/view'
import { activitiesOf } from './activity'
import { EmptyRing, RingsButton } from './Rings'
import { tokenImage } from './Tokens'
import { TurnIcon } from './TurnIcon'

interface Props {
  players: PlayerSummary[]
  winner?: PlayerId
  /** Whose turn it is. */
  current?: PlayerId
  me: PlayerId
  /** Mine: it decides which side I see the table from. */
  seat: number
  /** Click on my own orbs and gems. Those of others can only be looked at. */
  onOpenMenu: (e: MouseEvent<HTMLElement>) => void
  /** Click on the rings of anybody. */
  onOpenRings: (owner: PlayerId) => void
  /** Absent in the base game, which has no rings. */
  onTakeRing?: () => void
}

/**
 * A layer over the table. Not inside the table: there the cards, which have to be draggable
 * anywhere, would cover it, and nobody would notice that someone is searching the deck.
 */
export function PlayerCorners({ players, winner, current, me, seat, onOpenMenu, onOpenRings, onTakeRing }: Props) {
  return (
    <div className="corner-layer">
      {players.map((p) => {
        const { x, y } = areaOnScreen(seat, p.seat)
        const isMe = p.id === me
        const { orb, gem } = tokensOf(p)
        const rings = p.rings ?? []
        const hasRings = rings.length > 0
        const hasPlace = isMe && onTakeRing && rings.length < RINGS_PER_PLAYER
        const activities = activitiesOf(p, players)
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
            data-seat={p.seat}
            className={['corner', y === 0 ? 'top' : 'bottom', p.connected ? '' : 'offline'].join(' ').trim()}
            style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${AREA_SIZE * 100}%`, height: `${AREA_SIZE * 100}%` }}
          >
            <div className="corner-label">
              <div className="corner-name">
                <span className="seat-dot" />
                {p.id === current && <TurnIcon isMe={isMe} />}
                <span className="area-name">{p.name}</span>
                {isMe && <span className="corner-me">(yo)</span>}
              </div>
              {p.id === winner && <span className="corner-activity">¡Ganó la cerveza!</span>}
              {activities.length > 0 && <span className="corner-activity">({activities.join(', ')})</span>}
            </div>
            {(hasRings || hasPlace) && (
              <div className="corner-rings-place">
                {hasRings && <RingsButton rings={rings} owner={isMe ? null : p.name} onClick={() => onOpenRings(p.id)} />}
                {hasPlace && <EmptyRing onClick={onTakeRing} />}
              </div>
            )}
            <div className="corner-counts">
              <span
                className="token-count"
                data-hand-of={p.id}
                role="img"
                aria-label={`${isMe ? 'Mis cartas en la mano' : `Cartas en la mano de ${p.name}`}: ${p.handCount}${p.instantCount ? ` (${p.instantCount} ${p.instantCount === 1 ? 'instantánea' : 'instantáneas'})` : ''}`}
              >
                <span className="hand-icon">
                  <img src="/tokens/hand.svg" alt="" draggable={false} />
                  {/* On the icon: a phone has no room for another count. */}
                  {p.instantCount && <span className="instant-count">{p.instantCount}</span>}
                </span>
                {p.handCount}
              </span>
              {p.barrierCount !== undefined && <Barriers player={p} isMe={isMe} count={p.barrierCount} />}
              {isMe ? (
                <button
                  {...common}
                  aria-label={`Mis orbes y gemas: ${orb} y ${gem}`}
                  aria-haspopup="menu"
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
          </div>
        )
      })}
    </div>
  )
}

/** Without barriers, the next 3 gems win: a beer says so better than a zero. */
function Barriers({ player, isMe, count }: { player: PlayerSummary; isMe: boolean; count: number }) {
  const name = isMe ? 'Mis barreras' : `Barreras de ${player.name}`
  const isLast = count === 0
  return (
    <span
      className="token-count"
      data-barriers-of={player.id}
      role="img"
      aria-label={`${name}: ${isLast ? 'ninguna, va por la cerveza' : count}`}
    >
      <img src={`/tokens/${isLast ? 'beer' : 'lock'}.svg`} alt="" draggable={false} />
      {!isLast && count}
    </span>
  )
}
