/** Undoes my last action, if it is one of the few that can't be undone by hand. See docs/architecture.md, §47. */
import type { Undoable } from '../shared/undo'

/** As in the menus where they were chosen. */
export const UNDOABLE_LABELS: Record<Undoable, string> = {
  recycleDiscard: 'Barajar y mandar al mazo',
  shuffle: 'Barajar',
  addBarrier: 'Agregar barrera',
  returnToDeck: 'Abajo del mazo',
  drinkBeer: 'Tomar cerveza',
}

/** Always there, so that its neighbors never move. Without an `action` there is nothing to undo. */
export function UndoButton({ action, onUndo }: { action?: Undoable; onUndo: () => void }) {
  const label = action ? `Deshacer «${UNDOABLE_LABELS[action]}»` : 'Deshacer'
  return (
    <button className="undo" aria-label={label} title={action ? label : 'Nada para deshacer'} disabled={!action} onClick={onUndo}>
      <img src="/tokens/undo.svg" alt="" draggable={false} />
    </button>
  )
}
