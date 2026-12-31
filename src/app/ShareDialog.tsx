import { useId, useRef, useState } from 'react'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'

/** The link of the room, to copy it or to send it with the share menu of the phone. */
export function ShareDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const ref = useModal()
  const linkRef = useRef<HTMLInputElement>(null)
  const [titleId, linkId] = [useId(), useId()]
  const [message, setMessage] = useState('')

  async function copy() {
    try {
      // Throws where there is no clipboard: browsers only offer it over HTTPS (or on localhost).
      await navigator.clipboard.writeText(url)
      setMessage('¡Link copiado!')
    } catch {
      linkRef.current?.focus()
      linkRef.current?.select()
      setMessage('No se pudo copiar. Copialo a mano: ya está seleccionado.')
    }
  }

  function send() {
    // It also fails when they close that menu without choosing anything, which is not an error.
    navigator.share({ title: 'MyT', text: '¡Unite a mi partida de MyT!', url }).catch(() => {})
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog share-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Compartir</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div className="name-field">
          <label htmlFor={linkId}>Link de la partida</label>
          <input id={linkId} ref={linkRef} value={url} readOnly onFocus={(e) => e.target.select()} />
          <p>Cualquiera que lo tenga puede entrar, si hay lugar.</p>
          <p role="status">{message}</p>
        </div>
        <div className="share-actions">
          {/* WhatsApp and the like. Phones have it, but not every browser on a computer. */}
          {'share' in navigator && !!navigator.share && (
            <button onClick={send}>
              <ShareIcon />
              Compartir con…
            </button>
          )}
          <button className="primary" onClick={copy}>
            Copiar link
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** The usual three dots joined by two lines. */
const ShareIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="currentColor" strokeWidth="2">
    <path d="M18 5 6 12l12 7" fill="none" />
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
  </svg>
)
