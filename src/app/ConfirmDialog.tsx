import { useId } from 'react'
import { useModal } from './useModal'

export interface Question {
  title: string
  /** What will happen, above all what would be lost. */
  text: string
  /** The text of the button. It says what it does, instead of "Aceptar". */
  confirm: string
  /** The other button. "Cancelar" if absent. */
  cancel?: string
  /** Something is lost: a red button. */
  danger?: boolean
  image?: string
  onConfirm: () => void
}

/**
 * "Are you sure?", instead of the browser's confirm(), which stops the page: the moves of the
 * others would not be seen until it is answered.
 */
export function ConfirmDialog({ question, onClose }: { question: Question; onClose: () => void }) {
  const ref = useModal()
  const [titleId, textId] = [useId(), useId()]

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      className="search-dialog confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        {question.image && <img src={question.image} alt="" />}
        <header>
          <h2 id={titleId}>{question.title}</h2>
        </header>
        <p id={textId}>{question.text}</p>
        <footer className="dialog-footer">
          {/* The first button takes the focus, so an Enter by accident does nothing. */}
          <button onClick={() => ref.current?.close()}>{question.cancel ?? 'Cancelar'}</button>
          <button
            className={question.danger ? 'danger-fill' : 'primary'}
            onClick={() => {
              ref.current?.close()
              question.onConfirm()
            }}
          >
            {question.confirm}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
