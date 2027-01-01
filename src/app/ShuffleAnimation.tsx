/** Some cards of the deck that go in and out, to both sides, when it is shuffled. See docs/architecture.md, §48. */
import { useContext, useState, type CSSProperties } from 'react'
import { cardImage } from '../shared/cards'
import { GameContext } from './GameContext'

const CARDS = 6

/** `shuffles`: how many there have been. Each time it changes, the animation plays once. */
export function ShuffleAnimation({ shuffles }: { shuffles?: number }) {
  const game = useContext(GameContext)
  // It starts with those from before I came, which are old news.
  const [seen, setSeen] = useState(shuffles)
  const [playing, setPlaying] = useState(false)
  if (shuffles !== seen) {
    setSeen(shuffles)
    setPlaying(true)
  }
  if (!playing) return null

  return (
    // The key starts it again if the deck is shuffled twice in a row.
    <div key={shuffles} className="shuffle" aria-hidden="true">
      {Array.from({ length: CARDS }, (_, i) => (
        <img
          key={i}
          src={cardImage(null, game)}
          alt=""
          draggable={false}
          style={{ '--i': i, '--side': i % 2 ? -1 : 1 } as CSSProperties}
          onAnimationEnd={i === CARDS - 1 ? () => setPlaying(false) : undefined}
        />
      ))}
    </div>
  )
}
