import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { httpLobbyApi, findOutage, ServerProblem } from './api'
import { LobbyPage } from './LobbyPage'
import { OutageNotice, resetTime } from './OutageNotice'

const dialog = () => screen.queryByRole('alertdialog')

describe('resetTime: in the time zone of the player', () => {
  const at = (now: string, timeZone: string) => resetTime(new Date(now), timeZone)

  it('says the day and the hour', () => {
    expect(at('2027-01-01T20:00:00Z', 'America/Argentina/Buenos_Aires')).toBe('hoy a las 21:00')
    expect(at('2027-01-02T01:00:00Z', 'America/Argentina/Buenos_Aires')).toBe('mañana a las 21:00')
    expect(at('2027-01-01T20:00:00Z', 'Europe/Madrid')).toBe('mañana a la 01:00')
    expect(at('2027-01-01T20:00:00Z', 'UTC')).toBe('mañana a las 00:00')
    expect(at('2027-01-01T23:30:00Z', 'Asia/Kolkata')).toBe('hoy a las 05:30')
  })
})

describe('OutageNotice', () => {
  it('explains the limit in a dialog, and leaves a banner when it is closed', async () => {
    const onRetry = vi.fn()
    render(<OutageNotice problem={new ServerProblem('dailyLimit')} onRetry={onRetry} />)
    expect(dialog()).toHaveAccessibleName('Se alcanzó el límite diario del servidor')
    expect(dialog()).toHaveTextContent(/Vas a poder volver a jugar (hoy|mañana) a las? \d\d:\d\d/)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(dialog()).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Límite diario alcanzado')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('does not mention the limit when it is not sure', () => {
    render(<OutageNotice problem={new ServerProblem('unavailable')} onRetry={vi.fn()} />)
    expect(dialog()).toHaveAccessibleName('El servidor no está disponible')
    expect(dialog()).toHaveTextContent('Probá de nuevo en un rato')
    expect(dialog()).not.toHaveTextContent('límite')
  })

  it('opens again if it fails again', async () => {
    const { rerender } = render(<OutageNotice problem={new ServerProblem('dailyLimit')} onRetry={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    rerender(<OutageNotice problem={new ServerProblem('dailyLimit')} onRetry={vi.fn()} />)
    expect(dialog()).toBeInTheDocument()
  })
})

describe('the lobby without a server', () => {
  const me = { id: 'p1', name: 'Mago Veloz' }

  it('says so when the rooms cannot be loaded, until it works', async () => {
    const api = { listRooms: vi.fn().mockRejectedValueOnce(new ServerProblem('dailyLimit')).mockResolvedValue([]), createRoom: vi.fn() }
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} />)
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleName(/límite diario/)
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('No hay partidas abiertas todavía.')).toBeInTheDocument()
    expect(dialog()).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says so when a room cannot be created', async () => {
    const api = { listRooms: vi.fn().mockResolvedValue([]), createRoom: vi.fn().mockRejectedValue(new ServerProblem('dailyLimit')) }
    render(<LobbyPage me={me} api={api} onJoin={vi.fn()} onRename={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Crear partida' }))
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleName(/límite diario/)
  })
})

describe('what the answers of the server mean', () => {
  const answer = (status: number) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('[]', { status })))
  afterEach(() => vi.unstubAllGlobals())

  it('429 is the daily limit: ours, and the one Cloudflare gives', async () => {
    answer(429)
    await expect(httpLobbyApi.listRooms()).rejects.toMatchObject({ outage: 'dailyLimit' })
    expect(await findOutage()).toBe('dailyLimit')
  })

  it('a 5xx is the server being unavailable', async () => {
    answer(503)
    await expect(httpLobbyApi.listRooms()).rejects.toMatchObject({ outage: 'unavailable' })
    expect(await findOutage()).toBe('unavailable')
  })

  it('without an answer it may be my connection, so it is not blamed on the server', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(httpLobbyApi.listRooms()).rejects.not.toBeInstanceOf(ServerProblem)
    expect(await findOutage()).toBeNull()
  })
})
