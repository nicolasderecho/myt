/** What the chat button opens: the messages, and in another tab the log of moves. See docs/architecture.md, §51 and §52. */
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { MAX_CHAT_LENGTH, type ChatMessage } from '../shared/chat'
import type { LogEntry } from '../shared/log'
import { CloseButton } from './CloseButton'
import { useModal } from './useModal'
import type { ChatResult } from './useRoom'

const PROBLEMS: Record<Exclude<ChatResult, 'sent'>, string> = {
  offline: 'Sin conexión. Probá de nuevo en un momento.',
  tooFast: 'Esperá unos segundos para mandar otro mensaje.',
}

const TABS = [
  { id: 'chat', label: 'Chat' },
  { id: 'log', label: 'Registro' },
] as const
export type ChatTab = (typeof TABS)[number]['id']

interface Props {
  messages: readonly ChatMessage[]
  log: readonly LogEntry[]
  tab: ChatTab
  onTab: (tab: ChatTab) => void
  /** Messages that arrived while I was in the other tab. */
  unread: number
  onSend: (text: string) => ChatResult
  onClose: () => void
}

export function ChatDialog({ messages, log, tab, onTab, unread, onSend, onClose }: Props) {
  const ref = useModal()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // Here and not in the form, so that what I was writing survives a look at the other tab.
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

  /** As in any tabs: one stop for Tab, and the arrows go from one to the other. There are two, so both arrows do the same. */
  function onTabKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const other = tab === 'chat' ? 'log' : 'chat'
    onTab(other)
    document.getElementById(`${id}-${other}`)?.focus()
  }

  return (
    <dialog
      ref={ref}
      className="search-dialog chat-dialog"
      aria-label="Chat"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <div role="tablist" className="chat-tabs" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`${id}-${t.id}`}
                role="tab"
                aria-selected={t.id === tab}
                aria-controls={`${id}-panel`}
                aria-label={t.id === 'chat' && unread > 0 ? `Chat (${unread} sin leer)` : undefined}
                tabIndex={t.id === tab ? 0 : -1}
                onClick={() => onTab(t.id)}
              >
                {t.label}
                {t.id === 'chat' && unread > 0 && <span className="chat-unread">{unread}</span>}
              </button>
            ))}
          </div>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="chat-panel">
          {tab === 'chat' ? (
            <>
              <Lines key="chat" ref={list} empty="Todavía no hay mensajes." live>
                {messages.map((m) => (
                  <Line key={m.id} {...m} name={`${m.name}:`} />
                ))}
              </Lines>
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
            </>
          ) : (
            <Lines key="log" empty="Todavía no hay movimientos.">
              {log.map((entry) => (
                <Line key={entry.id} {...entry} />
              ))}
            </Lines>
          )}
        </div>
      </div>
    </dialog>
  )
}

/** `live`: screen readers read what arrives. Not for the log, which would never let them finish. */
function Lines({ ref, empty, live, children }: { ref?: Ref<HTMLDivElement>; empty: string; live?: boolean; children: ReactNode[] }) {
  return (
    // tabIndex: to scroll it with the keyboard.
    <div ref={ref} className="chat-messages" tabIndex={0}>
      {children.length === 0 ? <p>{empty}</p> : <ol aria-live={live ? 'polite' : undefined}>{children}</ol>}
    </div>
  )
}

function Line({ at, seat, name, text }: { at: number; seat: number; name: string; text: string }) {
  return (
    <li data-seat={seat}>
      <time dateTime={new Date(at).toISOString()}>{timeOf(at)}</time> <b>{name}</b> {text}
    </li>
  )
}

/** In the time zone of whoever reads it. */
const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
