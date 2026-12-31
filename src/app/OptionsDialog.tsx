import { useId } from 'react'
import { CloseButton } from './CloseButton'
import { BACKGROUNDS, type Background } from './useBackground'
import { useModal } from './useModal'

interface Props {
  playersShown: boolean
  onTogglePlayers: () => void
  background: Background
  onBackground: (id: Background) => void
  onClose: () => void
}

/** How I like to see the game. Everything is applied at once, so there is nothing to save. */
export function OptionsDialog({ playersShown, onTogglePlayers, background, onBackground, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()

  return (
    <dialog
      ref={ref}
      className="search-dialog options-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Opciones</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div className="options">
          <div className="show-players">
            <label>
              <input type="checkbox" checked={playersShown} onChange={onTogglePlayers} />
              Mostrar jugadores
            </label>
          </div>
          <fieldset className="show-players backgrounds">
            <legend>Fondo de la mesa</legend>
            {BACKGROUNDS.map(({ id, label }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="background"
                  checked={id === background}
                  onChange={() => onBackground(id)}
                />
                <span className="background-sample" data-sample={id} />
                {label}
              </label>
            ))}
          </fieldset>
        </div>
      </div>
    </dialog>
  )
}
