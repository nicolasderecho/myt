import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
    render(<LobbyPage me={me} api={fakeApi()} onJoin={vi.fn()} onRename={vi.fn()} />)
    expect(screen.getByText('Mago Veloz')).toBeInTheDocument()
  })

  it('lists available rooms with their player count', async () => {
    const api = fakeApi([{ id: 'r1', name: 'Mesa de Ana', players: 2, createdAt: 1 }])
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} />)
    expect(await screen.findByText('Mesa de Ana')).toBeInTheDocument()
    expect(screen.getByText('2/4 jugadores')).toBeInTheDocument()
  })

  it('shows an empty state when there are no rooms', async () => {
    render(<LobbyPage me={me} api={fakeApi()} onJoin={vi.fn()} onRename={vi.fn()} />)
    expect(await screen.findByText(/no hay partidas abiertas/i)).toBeInTheDocument()
  })

  it('hosting creates a room with my name and joins it', async () => {
    const api = fakeApi()
    const onJoin = vi.fn()
    render(<LobbyPage me={me} api={api} onJoin={onJoin} onRename={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /crear partida/i }))
    expect(api.createRoom).toHaveBeenCalledWith('Mago Veloz')
    expect(onJoin).toHaveBeenCalledWith('new-room')
  })

  it('joins an existing room', async () => {
    const onJoin = vi.fn()
    const api = fakeApi([{ id: 'r1', name: 'Mesa de Ana', players: 1, createdAt: 1 }])
    render(<LobbyPage me={me} api={api} onJoin={onJoin} onRename={vi.fn()} />)
    await userEvent.click(await screen.findByRole('button', { name: /unirse/i }))
    expect(onJoin).toHaveBeenCalledWith('r1')
  })

  it('does not let me join a full room', async () => {
    const api = fakeApi([{ id: 'r1', name: 'Mesa de Ana', players: 4, createdAt: 1 }])
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} />)
    expect(await screen.findByRole('button', { name: 'Llena' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /unirse/i })).toBeNull()
  })
})

describe('refreshing the list of rooms', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const ana = { id: 'r1', name: 'Mesa de Ana', players: 1, createdAt: 1 }
  const button = () => screen.getByRole('button', { name: /actualiz/i })
  /** Lets time pass, and pending promises finish. */
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  async function open(api: LobbyApi) {
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} />)
    await pass(0)
  }

  function switchTab(state: 'hidden' | 'visible') {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
    fireEvent(document, new Event('visibilitychange'))
  }

  it('loads once and does not ask again by itself', async () => {
    const api = fakeApi()
    await open(api)
    await pass(60_000)
    expect(api.listRooms).toHaveBeenCalledOnce()
  })

  it('can wait before the first load, for the server to see me leave a room', async () => {
    const api = fakeApi()
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} loadDelayMs={500} />)
    await pass(499)
    expect(api.listRooms).not.toHaveBeenCalled()
    expect(button()).toBeDisabled()
    await pass(1)
    expect(api.listRooms).toHaveBeenCalledOnce()
  })

  it('the button loads the rooms again', async () => {
    const api = fakeApi()
    await open(api)
    await pass(10_000)
    vi.mocked(api.listRooms).mockResolvedValue([ana])
    fireEvent.click(button())
    await pass(0)
    expect(screen.getByText('Mesa de Ana')).toBeInTheDocument()
  })

  it('is disabled while loading and for 10 s after, counting down', async () => {
    const api = fakeApi()
    let answer!: (rooms: RoomSummary[]) => void
    vi.mocked(api.listRooms).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await open(api)
    await pass(30_000) // a slow answer: the wait starts when it arrives
    expect(button()).toBeDisabled()
    expect(button()).toHaveTextContent('Actualizando…')

    answer([])
    await pass(0)
    expect(button()).toHaveTextContent('Actualizar (10 s)')
    await pass(9_000)
    expect(button()).toBeDisabled()
    expect(button()).toHaveTextContent('Actualizar (1 s)')
    await pass(1_000)
    expect(button()).toBeEnabled()
    expect(button()).toHaveTextContent(/^Actualizar$/)
  })

  it('can be retried at once after an error, which goes away when it works', async () => {
    const api = fakeApi([ana])
    vi.mocked(api.listRooms).mockRejectedValueOnce(new Error('offline'))
    await open(api)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar')
    fireEvent.click(button())
    await pass(0)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Mesa de Ana')).toBeInTheDocument()
  })

  it('refreshes when I come back to the tab, but not within the 10 s', async () => {
    const api = fakeApi()
    await open(api)
    switchTab('hidden')
    await pass(5_000)
    switchTab('visible')
    await pass(0)
    expect(api.listRooms).toHaveBeenCalledTimes(1)

    await pass(5_000)
    switchTab('hidden')
    await pass(0)
    expect(api.listRooms).toHaveBeenCalledTimes(1)
    switchTab('visible')
    await pass(0)
    expect(api.listRooms).toHaveBeenCalledTimes(2)
  })
})
