import { act, fireEvent, render, screen, within } from '@testing-library/react'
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

  it('says which rooms play the expansion', async () => {
    const api = fakeApi([
      { id: 'r1', name: 'Mesa de Ana', players: 1, createdAt: 1, game: 'expansion' },
      { id: 'r2', name: 'Mesa de Bob', players: 1, createdAt: 1, game: 'base' },
      { id: 'r3', name: 'Mesa vieja', players: 1, createdAt: 1 }, // saved before there was a choice
    ])
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} />)
    const rooms = await screen.findAllByRole('listitem')
    expect(rooms.map((room) => within(room).queryByText('Expansión') !== null)).toEqual([true, false, false])
  })

  it('shows an empty state when there are no rooms', async () => {
    render(<LobbyPage me={me} api={fakeApi()} onJoin={vi.fn()} onRename={vi.fn()} />)
    expect(await screen.findByText(/no hay partidas abiertas/i)).toBeInTheDocument()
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

describe('creating a room', () => {
  async function open(api = fakeApi()) {
    const [user, onJoin] = [userEvent.setup(), vi.fn()]
    render(<LobbyPage me={me} api={api} onJoin={onJoin} onRename={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Crear partida' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Crear partida' }))
    const name = dialog.getByRole('textbox', { name: 'Nombre de la mesa' })
    return { api, user, onJoin, dialog, name, create: () => user.click(dialog.getByRole('button', { name: 'Crear' })) }
  }

  it('asks first. Without a name, the server uses mine', async () => {
    const { api, onJoin, name, create } = await open()
    expect(api.createRoom).not.toHaveBeenCalled()
    expect(name).toHaveAttribute('placeholder', 'Mesa de Mago Veloz')
    await create()
    expect(api.createRoom).toHaveBeenCalledExactlyOnceWith({ hostName: 'Mago Veloz', game: 'base', isPrivate: false })
    expect(onJoin).toHaveBeenCalledWith('new-room')
  })

  it('with a name, and Enter instead of the button', async () => {
    const { api, user, name } = await open()
    await user.type(name, '  Viernes de magos {Enter}')
    expect(api.createRoom).toHaveBeenCalledExactlyOnceWith({
      hostName: 'Mago Veloz',
      roomName: 'Viernes de magos',
      game: 'base',
      isPrivate: false,
    })
  })

  it('a private one needs no name, since nobody would see it', async () => {
    const { api, user, dialog, name, create } = await open()
    await user.type(name, 'Viernes')
    await user.click(dialog.getByRole('checkbox', { name: 'Mesa privada' }))
    expect(name).toBeDisabled()
    await create()
    expect(api.createRoom).toHaveBeenCalledExactlyOnceWith({ hostName: 'Mago Veloz', game: 'base', isPrivate: true })
  })

  it('is of the base game, unless I choose the expansion', async () => {
    const { api, user, dialog, create } = await open()
    expect(dialog.getByRole('radio', { name: 'Juego base' })).toBeChecked()
    await user.click(dialog.getByRole('radio', { name: 'Expansión' }))
    await create()
    expect(api.createRoom).toHaveBeenCalledExactlyOnceWith({
      hostName: 'Mago Veloz',
      game: 'expansion',
      isPrivate: false,
    })
  })

  it('stays open after an error, to try again', async () => {
    const api = fakeApi()
    vi.mocked(api.createRoom).mockRejectedValueOnce(new Error('offline'))
    const { dialog, name, onJoin, user, create } = await open(api)
    await user.type(name, 'Viernes')
    await create()
    expect(dialog.getByRole('alert')).toHaveTextContent('No se pudo crear la partida')
    expect(name).toHaveValue('Viernes')
    await create()
    expect(onJoin).toHaveBeenCalledWith('new-room')
  })

  it('"Cancelar" creates nothing', async () => {
    const { api, user, dialog } = await open()
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.createRoom).not.toHaveBeenCalled()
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
