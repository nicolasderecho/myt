/** The button and the notices of the chat. See docs/architecture.md, §51. */
import { useEffect, useState } from 'react'
import type { ChatMessage } from '../shared/chat'
import type { PlayerId } from '../shared/game'
import type { LogEntry } from '../shared/log'
import { ChatDialog, type ChatTab } from './ChatDialog'
import type { ChatResult } from './useRoom'

/** As long as the animation in index.css. */
const NOTICE_MS = 5000

interface Props {
  messages: readonly ChatMessage[]
  log: readonly LogEntry[]
  me: PlayerId
  open: boolean
  onOpen: () => void
  onClose: () => void
  onSend: (text: string) => ChatResult
}

export function Chat({ messages, log, me, open, onOpen, onClose, onSend }: Props) {
  const newest = messages.at(-1)
  const newestId = newest?.id ?? 0
  // Both start with what was there when I came, which is old news.
  const [readId, setReadId] = useState(newestId)
  const [noticedId, setNoticedId] = useState(newestId)
  const [notice, setNotice] = useState<ChatMessage | null>(null)
  const [tab, setTab] = useState<ChatTab>('chat')

  if (open && tab === 'chat' && readId !== newestId) setReadId(newestId)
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
        onClick={() => {
          // The one I left, unless there is something to read.
          if (unread > 0) setTab('chat')
          onOpen()
        }}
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
      {open && <ChatDialog messages={messages} log={log} tab={tab} onTab={setTab} unread={unread} onSend={onSend} onClose={onClose} />}
    </>
  )
}
