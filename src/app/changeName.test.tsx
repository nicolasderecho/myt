import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'
import { LobbyPage } from './LobbyPage'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [
    { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 1 },
    { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0 },
  ],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 30,
  discard: [],
  table: [],
}
const api = { listRooms: vi.fn().mockResolvedValue([]), createRoom: vi.fn() }

const pages = {
  lobby: (onRename: (name: string) => void) => (
    <LobbyPage me={{ id: 'ana', name: 'Ana' }} api={api} onJoin={vi.fn()} onRename={onRename} />
  ),
  table: (onRename: (name: string) => void) => (
    <GameTable view={view} send={vi.fn()} onLeave={vi.fn()} onRename={onRename} />
  ),
}

describe.each(['lobby', 'table'] as const)('changing my name (%s)', (page) => {
  async function open() {
    const onRename = vi.fn()
    const user = userEvent.setup()
    render(pages[page](onRename))
    await user.click(screen.getByRole('button', { name: /^cambiar mi nombre/i }))
    return { onRename, user, input: screen.getByRole('textbox', { name: 'Tu nombre' }) }
  }
  const dialog = () => screen.queryByRole('dialog')

  it('starts with my name, and Enter saves the new one without spaces around it', async () => {
    const { onRename, user, input } = await open()
    expect(input).toHaveValue('Ana')
    await user.clear(input)
    await user.type(input, '  Anita {Enter}')
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Anita')
    expect(dialog()).toBeNull()
  })

  it('does not save an empty name', async () => {
    const { onRename, user, input } = await open()
    await user.clear(input)
    await user.type(input, '   {Enter}')
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    expect(onRename).not.toHaveBeenCalled()
    expect(dialog()).not.toBeNull()
  })

  it('takes no more characters than the server accepts', async () => {
    const { onRename, user, input } = await open()
    await user.clear(input)
    await user.type(input, 'x'.repeat(30))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onRename).toHaveBeenCalledExactlyOnceWith('x'.repeat(24))
  })

  it('says nothing if I cancel or leave it as it was', async () => {
    const { onRename, user } = await open()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(dialog()).toBeNull()
    await user.click(screen.getByRole('button', { name: /^cambiar mi nombre/i }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(dialog()).toBeNull()
    expect(onRename).not.toHaveBeenCalled()
  })
})
