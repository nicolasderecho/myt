/** Swapping all my orbs and gems with another player (Balanza). See docs/architecture.md, §34. */
import { useId, useState } from 'react'
import type { PlayerId } from '../shared/game'
import { TOKENS, tokensOf } from '../shared/tokens'
import type { PlayerSummary } from '../shared/view'
import { tokenImage } from './Tokens'
import { useModal } from './useModal'

interface Props {
  me: PlayerSummary
  others: PlayerSummary[]
  onSwap: (playerId: PlayerId) => void
  onClose: () => void
}

const inWords = (player: PlayerSummary) => {
  const { orb, gem } = tokensOf(player)
  return `orbes: ${orb}, gemas: ${gem}`
}

/** The dialog is already the question: there is no "are you sure?" after it, and swapping again undoes it. */
export function SwapTokensDialog({ me, others, onSwap, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [playerId, setPlayerId] = useState<PlayerId | undefined>(others.length === 1 ? others[0].id : undefined)
  const chosen = others.find((p) => p.id === playerId) // they can leave while I choose

  function confirm() {
    if (!chosen) return
    onSwap(chosen.id)
    ref.current?.close()
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog swap-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Intercambiar orbes y gemas</h2>
        </header>
        <p>
          Tenés <Counts player={me} />. Le das todo a otro jugador, y te quedás con todo lo suyo.
        </p>
        <fieldset className="show-players">
          <legend>¿Con quién?</legend>
          {others.map((p) => (
            <label key={p.id} data-seat={p.seat}>
              <input
                type="radio"
                name="swap-with"
                aria-label={`${p.name} (${inWords(p)})`}
                checked={p.id === chosen?.id}
                onChange={() => setPlayerId(p.id)}
              />
              <span className="seat-dot" />
              <span className="area-name">{p.name}</span>
              <Counts player={p} />
            </label>
          ))}
        </fieldset>
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cancelar</button>
          <button className="primary" disabled={!chosen} onClick={confirm}>
            Intercambiar
          </button>
        </footer>
      </div>
    </dialog>
  )
}

const Counts = ({ player }: { player: PlayerSummary }) => (
  <span className="swap-counts" role="img" aria-label={inWords(player)}>
    {TOKENS.map((token) => (
      <span key={token} className="token-count">
        <img src={tokenImage(token)} alt="" draggable={false} />
        {tokensOf(player)[token]}
      </span>
    ))}
  </span>
)
