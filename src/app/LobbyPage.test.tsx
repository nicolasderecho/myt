import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { RoomSummary } from '../shared/lobby'
import type { LobbyApi } from './api'
import { LobbyPage } from './LobbyPage'

const me = { id: 'p1', name: 'Mago Veloz' }

function fakeApi(rooms: RoomSummary[] = []): LobbyApi {
  return {
    listRooms: vi.fn().mockResolvedValue(rooms),
    createRoom: vi.fn().mockResolvedValue('new-room'),
  }
}

describe('LobbyPage', () => {
  it('shows who I am playing as', async () => {
    render(<LobbyPage me={me} api={fakeApi()} onJoin={vi.fn()} />)
    expect(screen.getByText('Mago Veloz')).toBeInTheDocument()
  })

  it('lists available rooms with their player count', async () => {
    const api = fakeApi([{ id: 'r1', name: 'Mesa de Ana', players: 2, createdAt: 1 }])
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} />)
    expect(await screen.findByText('Mesa de Ana')).toBeInTheDocument()
    expect(screen.getByText('2 jugadores')).toBeInTheDocument()
  })

  it('shows an empty state when there are no rooms', async () => {
    render(<LobbyPage me={me} api={fakeApi()} onJoin={vi.fn()} />)
    expect(await screen.findByText(/no hay partidas abiertas/i)).toBeInTheDocument()
  })

  it('hosting creates a room with my name and joins it', async () => {
    const api = fakeApi()
    const onJoin = vi.fn()
    render(<LobbyPage me={me} api={api} onJoin={onJoin} />)
    await userEvent.click(screen.getByRole('button', { name: /crear partida/i }))
    expect(api.createRoom).toHaveBeenCalledWith('Mago Veloz')
    expect(onJoin).toHaveBeenCalledWith('new-room')
  })

  it('joins an existing room', async () => {
    const onJoin = vi.fn()
    const api = fakeApi([{ id: 'r1', name: 'Mesa de Ana', players: 1, createdAt: 1 }])
    render(<LobbyPage me={me} api={api} onJoin={onJoin} />)
    await userEvent.click(await screen.findByRole('button', { name: /unirse/i }))
    expect(onJoin).toHaveBeenCalledWith('r1')
  })
})
