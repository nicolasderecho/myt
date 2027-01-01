/** Undoes my last action, if it is one of the few that can't be undone by hand. See docs/architecture.md, §47. */
import { UNDOABLE_LABELS, type Undoable } from '../shared/undo'

/** Always there, so that its neighbors never move. Without an `action` there is nothing to undo. */
export function UndoButton({ action, onUndo }: { action?: Undoable; onUndo: () => void }) {
  const label = action ? `Deshacer «${UNDOABLE_LABELS[action]}»` : 'Deshacer'
  return (
    <button className="undo" aria-label={label} title={action ? label : 'Nada para deshacer'} disabled={!action} onClick={onUndo}>
      <img src="/tokens/undo.svg" alt="" draggable={false} />
    </button>
  )
}
