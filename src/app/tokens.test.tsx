import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Tokens } from '../shared/tokens'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

function setup(mine?: Tokens, theirs?: Tokens, barrierCount?: number) {
  const send = vi.fn()
  const onLeave = vi.fn()
  const view: PlayerView = {
    me: 'ana',
    version: 1,
    players: [
      { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 0, tokens: mine, barrierCount },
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
  const items = () => screen.queryAllByRole('menuitem')
  const menu = () => items().map((i) => i.textContent)
  const enabled = () => items().flatMap((i) => (i.getAttribute('aria-disabled') === 'true' ? [] : [i.textContent]))
  return { send, onLeave, user, openMenu, menu, enabled }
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

  const [FORM, BREAK, DRINK, DROP_ORB, DROP_GEM] = [
    'Formar gema (3 orbes)',
    'Romper barrera (3 gemas)',
    'Tomar cerveza (3 gemas)',
    'Descartar 1 orbe',
    'Descartar 1 gema',
  ]

  it.each<[Tokens, number | undefined, string[]]>([
    [{ orb: 0, gem: 0 }, 2, []],
    [{ orb: 2, gem: 0 }, 2, [DROP_ORB]],
    [{ orb: 0, gem: 2 }, 2, [DROP_GEM]],
    [{ orb: 3, gem: 1 }, 2, [FORM, DROP_ORB, DROP_GEM]],
    [{ orb: 0, gem: 3 }, 2, [BREAK, DROP_GEM]],
    [{ orb: 0, gem: 2 }, 0, [DROP_GEM]],
    [{ orb: 0, gem: 3 }, 0, [DRINK, DROP_GEM]],
    [{ orb: 0, gem: 3 }, undefined, [DROP_GEM]], // the game has not started
  ])('with %j and %s barriers shows every option, but only some can be used', async (tokens, barriers, usable) => {
    const { openMenu, menu, enabled } = setup(tokens, undefined, barriers)
    await openMenu()
    expect(menu()).toEqual([FORM, BREAK, DRINK, DROP_ORB, DROP_GEM])
    expect(enabled()).toEqual(usable)
  })

  it('an option that cannot be used does nothing, and the menu stays open', async () => {
    const { send, user, openMenu, menu } = setup()
    await openMenu()
    const form = screen.getByRole('menuitem', { name: FORM })
    expect(form).toHaveFocus() // the keyboard can reach it, so that a screen reader says that it exists
    await user.click(form)
    await user.keyboard('{Enter}')
    expect(send).not.toHaveBeenCalled()
    expect(menu()).toHaveLength(5)
  })

  it('breaks a barrier', async () => {
    const { send, user, openMenu } = setup({ orb: 0, gem: 3 }, undefined, 1)
    await openMenu()
    await user.click(screen.getByRole('menuitem', { name: BREAK }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'breakBarrier' })
    expect(screen.queryByRole('menu')).toBeNull()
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

  it('asks before leaving with them, even without cards', async () => {
    const { user, onLeave } = setup({ orb: 0, gem: 1 })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: /Salir/ }))
    expect(confirm).toHaveBeenCalledWith('¿Salir de la partida? Perderás tus orbes y gemas y se liberará tu lugar.')
    expect(onLeave).not.toHaveBeenCalled()
  })
})
