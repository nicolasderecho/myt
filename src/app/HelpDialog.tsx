import { useId, type ReactNode } from 'react'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'

/** What can't be discovered by looking at the screen. To add a hint, add a line here. */
const SECTIONS: { title: string; hints: [how: ReactNode, what: string][] }[] = [
  {
    title: 'Teclado y mouse',
    hints: [
      [<><kbd>Alt</kbd> + pasar el mouse</>, 'Ampliar una carta'],
      [<kbd>F</kbd>, 'Voltear una carta'],
      [<><kbd>E</kbd> / <kbd>R</kbd></>, 'Girar una carta en la mesa'],
    ],
  },
  {
    title: 'Pantalla táctil',
    hints: [
      ['Mantener el dedo en una carta', 'Ampliarla'],
      ['Presionar un momento una carta de la mano y mover el dedo', 'Arrastrarla'],
    ],
  },
]

/** Both sections on every device: a laptop may have a touch screen, and a tablet a keyboard. */
export function HelpDialog({ onClose }: { onClose: () => void }) {
  const ref = useModal()
  const id = useId()

  return (
    <dialog
      ref={ref}
      className="search-dialog help-dialog"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={id}>Ayuda</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div className="help-sections">
          {SECTIONS.map(({ title, hints }, i) => (
            <section key={title} aria-labelledby={`${id}-${i}`}>
              <h3 id={`${id}-${i}`}>{title}</h3>
              <dl>
                {hints.map(([how, what]) => (
                  <div key={what}>
                    <dt>{how}</dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  )
}
