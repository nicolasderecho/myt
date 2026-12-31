import { useId, useState } from 'react'
import { randomRng, type Rng } from '../shared/rng'
import { useModal } from './useModal'

/** To add a message, add a line. */
export const WINNER_MESSAGES = [
  'Realmente eres el rey de reyes. ¡Salud!',
  'Tu pasión por la cerveza hizo que triunfaras a costa de aniquilar a tus mejores amigos. ¡Felicidades!',
  '¡Eres el mago supremo! Has demostrado que absolutamente nadie se interpone entre tú y una buena cerveza.',
]
export const LOSER_MESSAGES = [
  'No esperaba absolutamente nada de ti y aun así decepcionaste. ¡Todo un logro!',
  'Eres inútil, fracasado y bueno para nada en todos los aspectos de tu vida. ¿Qué te hizo pensar que en este juego iba a ser diferente?',
  'Pasarán los años y los aldeanos cantarán canciones recordando la humillación que recibiste el día de hoy. ¡Has hecho historia!',
]

interface Props {
  /** Null if it's me. */
  winnerName: string | null
  onClose: () => void
  rng?: Rng
}

/** Tells a player that they won or lost. Closing it leaves the table as it was, to look at it. */
export function GameOverDialog({ winnerName, onClose, rng }: Props) {
  const ref = useModal()
  const titleId = useId()
  const won = winnerName === null
  // State, so that it doesn't change under the reader's eyes when the table is drawn again.
  const [message] = useState(() => {
    const messages = won ? WINNER_MESSAGES : LOSER_MESSAGES
    return messages[Math.floor((rng ?? randomRng())() * messages.length)]
  })

  return (
    <dialog
      ref={ref}
      className="search-dialog game-over-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <img src={`/tokens/${won ? 'beer' : 'defeat'}.svg`} alt="" />
        <h2 id={titleId}>{won ? '¡Ganaste la cerveza!' : '¡Perdiste!'}</h2>
        {!won && <p>{winnerName} se quedó con la cerveza.</p>}
        <p className="game-over-message">{message}</p>
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cerrar</button>
        </footer>
      </div>
    </dialog>
  )
}
