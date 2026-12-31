/** The ✕ in the top right corner of a dialog that only shows something. Put it in its <header>. */
export const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="dialog-close" aria-label="Cerrar" title="Cerrar" onClick={onClick}>
    ✕
  </button>
)
