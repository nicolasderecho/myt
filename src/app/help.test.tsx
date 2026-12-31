import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [{ id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0 }],
  hand: [],
  deckCount: 30,
  discard: [],
  table: [{ id: 'c8', x: 0.2, y: 0.5, faceUp: true, rotation: 0, kind: 'bomba' }],
}

describe('help', () => {
  async function open() {
    const send = vi.fn()
    const user = userEvent.setup()
    render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    await user.click(screen.getByRole('menuitem', { name: 'Ayuda' }))
    return { send, user, dialog: screen.getByRole('dialog', { name: 'Ayuda' }) }
  }

  it.each([
    ['Teclado y mouse', ['ampliar', 'voltear', 'girar']],
    ['Pantalla táctil', ['ampliar', 'arrastrar']],
  ])('lists the hints for "%s"', async (title, hints) => {
    const { dialog } = await open()
    const section = within(dialog).getByRole('region', { name: title })
    for (const hint of hints) expect(section).toHaveTextContent(new RegExp(hint, 'i'))
  })

  it.each(['Cerrar', 'outside'])('closes (%s)', async (way) => {
    const { user, dialog } = await open()
    // A click on the <dialog> itself, and not on its content, is one on the backdrop.
    await user.click(way === 'outside' ? dialog : within(dialog).getByRole('button', { name: way }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('trying a key while reading does not touch the cards behind', async () => {
    const { send, user } = await open()
    screen.getByRole('button', { name: 'Bomba', hidden: true }).focus()
    await user.keyboard('f')
    expect(send).not.toHaveBeenCalled()
  })
})
