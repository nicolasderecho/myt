/** The button, the dialog and the notices of the chat. See docs/architecture.md, §51. */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { MAX_CHAT_LENGTH, type ChatMessage } from '../shared/chat'
import type { PlayerId } from '../shared/game'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'
import type { ChatResult } from './useRoom'

/** As long as the animation in index.css. */
const NOTICE_MS = 5000

const PROBLEMS: Record<Exclude<ChatResult, 'sent'>, string> = {
  offline: 'Sin conexión. Probá de nuevo en un momento.',
  tooFast: 'Esperá unos segundos para mandar otro mensaje.',
}

interface Props {
  messages: readonly ChatMessage[]
  me: PlayerId
  open: boolean
  onOpen: () => void
  onClose: () => void
  onSend: (text: string) => ChatResult
}

export function Chat({ messages, me, open, onOpen, onClose, onSend }: Props) {
  const newest = messages.at(-1)
  const newestId = newest?.id ?? 0
  // Both start with what was there when I came, which is old news.
  const [readId, setReadId] = useState(newestId)
  const [noticedId, setNoticedId] = useState(newestId)
  const [notice, setNotice] = useState<ChatMessage | null>(null)

  if (open && readId !== newestId) setReadId(newestId)
  if (open && notice) setNotice(null)
  if (noticedId !== newestId) {
    setNoticedId(newestId)
    if (newest && newest.player !== me && !open) setNotice(newest)
  }
  const unread = messages.filter((m) => m.id > readId && m.player !== me).length

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  return (
    <>
      <button
        className="chat-button"
        aria-label={unread ? `Chat (${unread} sin leer)` : 'Chat'}
        title="Chat"
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        Chat{unread > 0 && <span className="chat-unread">{unread}</span>}
      </button>
      {/* Always there: screen readers only read what changes inside. */}
      <p role="status" aria-label="Mensajes nuevos" className="chat-notice">
        {notice && (
          <span key={notice.id} data-seat={notice.seat}>
            <span>
              <b>{notice.name}:</b> {notice.text}
            </span>
          </span>
        )}
      </p>
      {open && <ChatDialog messages={messages} onSend={onSend} onClose={onClose} />}
    </>
  )
}

function ChatDialog({ messages, onSend, onClose }: Pick<Props, 'messages' | 'onSend' | 'onClose'>) {
  const ref = useModal()
  const titleId = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    // Ready to write with a keyboard. Not on touch: the one on the screen would cover half of it,
    // and maybe I only came to read.
    if (window.matchMedia?.('(hover: hover)').matches) input.current?.focus()
  }, [])

  function send(e: FormEvent) {
    e.preventDefault() // no page load
    const message = text.trim()
    if (!message) return
    const result = onSend(message)
    if (result !== 'sent') return setProblem(PROBLEMS[result])
    setText('')
    // To see mine, if I had scrolled up. 0 is the bottom: see .chat-messages.
    if (list.current) list.current.scrollTop = 0
    input.current?.focus() // the button took it, and the phone's keyboard would close
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog chat-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Chat</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div ref={list} className="chat-messages">
          {messages.length === 0 ? (
            <p>Todavía no hay mensajes.</p>
          ) : (
            <ol role="log" aria-label="Mensajes">
              {messages.map((m) => (
                <li key={m.id} data-seat={m.seat}>
                  <time dateTime={new Date(m.at).toISOString()}>{timeOf(m.at)}</time> <b>{m.name}:</b> {m.text}
                </li>
              ))}
            </ol>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
        <form className="chat-form" onSubmit={send}>
          <input
            ref={input}
            aria-label="Mensaje"
            placeholder="Escribí un mensaje"
            value={text}
            maxLength={MAX_CHAT_LENGTH}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => {
              setText(e.target.value)
              setProblem(null)
            }}
          />
          <button className="primary">Enviar</button>
        </form>
      </div>
    </dialog>
  )
}

/** In the time zone of whoever reads it. */
const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
