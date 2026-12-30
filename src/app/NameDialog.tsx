import { useId, useState, type FormEvent } from 'react'
import { MAX_NAME_LENGTH } from '../shared/protocol'
import { useModal } from './useModal'

interface Props {
  name: string
  /** Only called with a valid name that isn't the one I had. */
  onRename: (name: string) => void
  onClose: () => void
}

/** Asks for my new name. */
export function NameDialog({ name, onRename, onClose }: Props) {
  const ref = useModal()
  const titleId = useId()
  const inputId = useId()
  const [text, setText] = useState(name)
  const newName = text.trim()

  function save(e: FormEvent) {
    e.preventDefault() // no page load
    if (!newName) return
    if (newName !== name) onRename(newName)
    ref.current?.close() // which also gives the focus back to the button that opened this
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog name-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <form className="search-content" onSubmit={save}>
        <header>
          <h2 id={titleId}>Cambiar mi nombre</h2>
        </header>
        <div className="name-field">
          <label htmlFor={inputId}>Tu nombre</label>
          <input
            id={inputId}
            value={text}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            enterKeyHint="done"
            onFocus={(e) => e.target.select()}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <footer className="dialog-footer">
          <button type="button" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button className="primary" disabled={!newName}>
            Guardar
          </button>
        </footer>
      </form>
    </dialog>
  )
}
