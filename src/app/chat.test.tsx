import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '../shared/chat'
import { Chat } from './Chat'
import type { ChatResult } from './useRoom'

const message = (id: number, text: string, player = 'bob'): ChatMessage => ({
  id, text, player, name: player === 'bob' ? 'Bob' : 'Ana', seat: player === 'bob' ? 1 : 0, at: Date.UTC(2027, 0, 1, 12, 5),
})

function Table({ messages, onSend }: { messages: ChatMessage[]; onSend: (text: string) => ChatResult }) {
  const [open, setOpen] = useState(false)
  return <Chat messages={messages} me="ana" open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)} onSend={onSend} />
}

function setup(messages: ChatMessage[] = [], result: ChatResult = 'sent') {
  const onSend = vi.fn().mockReturnValue(result)
  const view = render(<Table messages={messages} onSend={onSend} />)
  return { user: userEvent.setup(), onSend, now: (next: ChatMessage[]) => view.rerender(<Table messages={next} onSend={onSend} />) }
}
const button = () => screen.getByRole('button', { name: /^Chat/ })
const notices = () => screen.getByRole('status', { name: 'Mensajes nuevos' })
const write = () => screen.getByRole('textbox', { name: 'Mensaje' })

describe('Chat', () => {
  it('shows each message with its time and who wrote it', async () => {
    const { user } = setup([message(1, 'hola'), message(2, 'buenas', 'ana')])
    await user.click(button())
    const lines = within(screen.getByRole('dialog', { name: 'Chat' })).getAllByRole('listitem')
    expect(lines.map((l) => l.textContent)).toEqual([
      expect.stringMatching(/^\d\d:05 Bob: hola$/),
      expect.stringMatching(/^\d\d:05 Ana: buenas$/),
    ])
    expect(lines[0]).toHaveAttribute('data-seat', '1')
  })

  it('sends with Enter, stays open and empties the box', async () => {
    const { user, onSend } = setup()
    await user.click(button())
    expect(screen.getByText('Todavía no hay mensajes.')).toBeInTheDocument()
    await user.type(write(), '  ¿me pasás una gema? {Enter}')
    expect(onSend).toHaveBeenCalledExactlyOnceWith('¿me pasás una gema?')
    expect(write()).toHaveValue('')
    await user.type(write(), '   {Enter}')
    expect(onSend).toHaveBeenCalledOnce()
  })

  it.each([
    ['offline', 'Sin conexión'],
    ['tooFast', 'Esperá unos segundos'],
  ] as const)('keeps the text if it could not be sent: %s', async (result, text) => {
    const { user } = setup([], result)
    await user.click(button())
    await user.type(write(), 'hola{Enter}')
    expect(write()).toHaveValue('hola')
    expect(screen.getByRole('alert')).toHaveTextContent(text)
    await user.type(write(), '!')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('counts what the others wrote since I last looked, and not what was there when I came', async () => {
    const old = [message(1, 'viejo')]
    const { user, now } = setup(old)
    expect(button()).toHaveAccessibleName('Chat')
    const more = [...old, message(2, 'uno'), message(3, 'mío', 'ana'), message(4, 'dos')]
    now(more)
    expect(button()).toHaveAccessibleName('Chat (2 sin leer)')
    await user.click(button())
    now([...more, message(5, 'tres')]) // read as it arrives
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(button()).toHaveAccessibleName('Chat')
  })

  it('shows a new message for a moment, but not mine, nor while the chat is open', async () => {
    const { user, now } = setup([message(1, 'viejo')])
    expect(notices()).toBeEmptyDOMElement()
    now([message(1, 'viejo'), message(2, 'nuevo')])
    expect(notices()).toHaveTextContent('Bob: nuevo')
    await user.click(button())
    now([message(2, 'nuevo'), message(3, 'otro')])
    expect(notices()).toBeEmptyDOMElement()
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    now([message(3, 'otro'), message(4, 'mío', 'ana')])
    expect(notices()).toBeEmptyDOMElement()
  })
})
