/** "Martina consumió Anulador", for a moment. See docs/architecture.md, §46. */
import { useEffect, useState } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { LastMove, PlayerId } from '../shared/game'
import { UNDOABLE_LABELS } from '../shared/undo'

/** As long as the animation in index.css. */
const SHOWN_FOR = 4000

const MINE = { used: 'Usaste', consumed: 'Consumiste', exploded: 'Hiciste explotar', discarded: 'Descartaste', undone: 'Deshiciste' }
const THEIRS = { used: 'usó', consumed: 'consumió', exploded: 'hizo explotar', discarded: 'descartó', undone: 'deshizo' }

export function MoveNotices({ lastMove, me }: { lastMove?: LastMove; me: PlayerId }) {
  // It starts with the one that was there when I came, which is old news.
  const [seen, setSeen] = useState(lastMove?.version)
  // A list, because Flash and the card it goes with come one right after the other.
  const [moves, setMoves] = useState<LastMove[]>([])
  if (lastMove?.version !== seen) {
    setSeen(lastMove?.version)
    if (lastMove) setMoves([...moves, lastMove].slice(-3))
  }

  return (
    // Always there: screen readers only read what changes inside.
    <p role="status" aria-label="Movimientos" className="move-notices">
      {moves.map((move) => (
        <Notice
          key={move.version}
          text={`${move.player === me ? MINE[move.how] : `${move.name} ${THEIRS[move.how]}`} ${objectOf(move)}`}
          onEnd={() => setMoves((all) => all.filter((m) => m !== move))}
        />
      ))}
    </p>
  )
}

const objectOf = (move: LastMove) =>
  move.how === 'undone' ? `«${UNDOABLE_LABELS[move.action]}»` : CARD_LABELS[move.kind] + (move.instant ? ' como instantánea' : '')

function Notice({ text, onEnd }: { text: string; onEnd: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onEnd, SHOWN_FOR)
    return () => clearTimeout(timer)
    // Only once: onEnd is a new function on every render, and each one would start the time again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <span>{text}</span>
}
