import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Tokens } from '../shared/tokens'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

function setup(mine?: Tokens, theirs?: Tokens) {
  const send = vi.fn()
  const onLeave = vi.fn()
  const view: PlayerView = {
    me: 'ana',
    version: 1,
    players: [
      { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0, tokens: mine },
      { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 0, tokens: theirs },
    ],
    hand: [],
    deckCount: 40,
    discard: [],
    table: [],
  }
  render(<GameTable view={view} send={send} onLeave={onLeave} onRename={vi.fn()} />)
  const user = userEvent.setup()
  const openMenu = () => user.click(screen.getByRole('button', { name: /^Mis orbes y gemas/ }))
  const menu = () => screen.queryAllByRole('menuitem').map((i) => i.textContent)
  return { send, onLeave, user, openMenu, menu }
}

afterEach(() => vi.restoreAllMocks())

describe('orbs and gems', () => {
  it.each([
    ['Pedir orbe', 'orb'],
    ['Pedir gema', 'gem'],
  ])('%s', async (name, token) => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'askToken', token })
  })

  it('shows how many everybody has', () => {
    setup({ orb: 2, gem: 1 })
    expect(screen.getByRole('button', { name: 'Mis orbes y gemas: 2 y 1' })).toHaveTextContent('21')
    expect(screen.getByRole('img', { name: 'Orbes y gemas de Bob: 0 y 0' })).toBeInTheDocument()
  })

  it.each<[Tokens, string[]]>([
    [{ orb: 2, gem: 0 }, ['Descartar 1 orbe']],
    [{ orb: 0, gem: 1 }, ['Descartar 1 gema']],
    [{ orb: 3, gem: 1 }, ['Formar gema (3 orbes)', 'Descartar 1 orbe', 'Descartar 1 gema']],
  ])('with %j offers only what I can do', async (tokens, items) => {
    const { openMenu, menu } = setup(tokens)
    await openMenu()
    expect(menu()).toEqual(items)
  })

  it.each([
    ['Formar gema (3 orbes)', { type: 'formGem' }],
    ['Descartar 1 orbe', { type: 'discardToken', token: 'orb' }],
    ['Descartar 1 gema', { type: 'discardToken', token: 'gem' }],
  ])('%s', async (item, action) => {
    const { send, user, openMenu } = setup({ orb: 3, gem: 1 })
    await openMenu()
    await user.click(screen.getByRole('menuitem', { name: item }))
    expect(send).toHaveBeenCalledExactlyOnceWith(action)
  })

  it('has no menu when I have nothing', () => {
    setup()
    expect(screen.getByRole('button', { name: /^Mis orbes y gemas/ })).toBeDisabled()
  })

  it('asks before leaving with them, even without cards', async () => {
    const { user, onLeave } = setup({ orb: 0, gem: 1 })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: /Salir/ }))
    expect(confirm).toHaveBeenCalledWith('¿Salir de la partida? Perderás tus orbes y gemas y se liberará tu lugar.')
    expect(onLeave).not.toHaveBeenCalled()
  })
})
