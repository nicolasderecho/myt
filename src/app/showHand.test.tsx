import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const [ana, bob, eva] = ['Ana', 'Bob', 'Eva'].map((name, seat) => ({
  id: name.toLowerCase(),
  name,
  seat,
  connected: true,
  handCount: 2,
}))
const baseView: PlayerView = {
  me: 'ana',
  version: 1,
  players: [ana, bob],
  hand: [
    { id: 'a', kind: 'fuego' },
    { id: 'b', kind: 'escudo' },
  ],
  deckCount: 34,
  discard: [],
  table: [],
}

function setup(over: Partial<PlayerView> = {}) {
  const send = vi.fn()
  const ui = (v: Partial<PlayerView>) => (
    <GameTable view={{ ...baseView, ...v }} send={send} onLeave={vi.fn()} onRename={vi.fn()} />
  )
  const { rerender } = render(ui(over))
  const user = userEvent.setup()
  const openDialog = async () => {
    await user.click(screen.getByRole('button', { name: 'Mostrar' }))
    return within(screen.getByRole('dialog', { name: 'Mostrar mi mano' }))
  }
  return { send, user, openDialog, update: (v: Partial<PlayerView>) => rerender(ui(v)) }
}

describe('showing my hand', () => {
  it('shows the whole hand to my only rival by default', async () => {
    const { send, user, openDialog } = setup()
    const dialog = await openDialog()
    await user.click(dialog.getByRole('button', { name: 'Mostrar 2 cartas' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'showHand', to: 'bob', cardIds: ['a', 'b'] })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leaves out the cards I deselect', async () => {
    const { send, user, openDialog } = setup()
    const dialog = await openDialog()
    await user.click(dialog.getByRole('button', { name: /^Fuego/ }))
    await user.click(dialog.getByRole('button', { name: 'Mostrar 1 carta' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'showHand', to: 'bob', cardIds: ['b'] })
  })

  it('makes me choose the player when there are several', async () => {
    const { send, user, openDialog } = setup({ players: [ana, bob, eva] })
    const dialog = await openDialog()
    const confirm = dialog.getByRole('button', { name: 'Mostrar 2 cartas' })
    expect(confirm).toBeDisabled()
    await user.click(dialog.getByRole('radio', { name: 'Eva' }))
    await user.click(confirm)
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'showHand', to: 'eva', cardIds: ['a', 'b'] })
  })

  it('never changes who or what by itself: a new card is left out, and an absent player is not replaced', async () => {
    const { user, openDialog, update } = setup({ players: [ana, bob, eva] })
    const dialog = await openDialog()
    await user.click(dialog.getByRole('radio', { name: 'Bob' }))
    update({
      players: [ana, { ...bob, connected: false }, eva],
      hand: [...baseView.hand, { id: 'c', kind: 'bomba' }],
    })
    expect(dialog.getByRole('button', { name: /^Bomba/ })).toHaveAttribute('aria-pressed', 'false')
    expect(dialog.getByRole('radio', { name: 'Eva' })).not.toBeChecked()
    expect(dialog.getByRole('button', { name: 'Mostrar 2 cartas' })).toBeDisabled()
  })

  it.each<[string, Partial<PlayerView>]>([
    ['no cards', { hand: [] }],
    ['nobody to show them to', { players: [ana, { ...bob, connected: false }] }],
  ])('is disabled with %s', (_, over) => {
    setup(over)
    expect(screen.getByRole('button', { name: 'Mostrar' })).toBeDisabled()
  })

  it('can be stopped', async () => {
    const { send, user } = setup({ players: [{ ...ana, showing: { to: 'bob', count: 2 } }, bob] })
    await user.click(screen.getByRole('button', { name: 'Dejar de mostrar' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'stopShowing', owner: 'ana' })
  })

  it.each([
    [1, 'mirando 1 carta de Ana'],
    [2, 'mirando 2 cartas de Ana'],
  ])('tells everyone who is looking at %i', (count, text) => {
    setup({ players: [{ ...ana, showing: { to: 'bob', count } }, bob] })
    const chip = within(screen.getByRole('banner')).getByText('Bob').closest('li')!
    expect(within(chip).getByText(text)).toBeInTheDocument()
  })
})

describe('cards someone shows me', () => {
  const shown: PlayerView['shown'] = [{ from: 'bob', cards: [{ id: 'x', kind: 'gema' }, { id: 'y', kind: 'bomba' }] }]
  const dialog = () => within(screen.getByRole('dialog', { name: 'Cartas de Bob (2)' }))

  it('can be just looked at', async () => {
    const { send, user } = setup({ shown })
    expect(dialog().queryByRole('button', { name: 'Quedármela' })).toBeNull()
    await user.click(dialog().getByRole('button', { name: 'Listo' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'stopShowing', owner: 'bob' })
  })

  it('lets me keep one', async () => {
    const { send, user } = setup({ shown })
    await user.click(dialog().getByRole('button', { name: /^Bomba/ }))
    await user.click(dialog().getByRole('button', { name: 'Quedármela' }))
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'takeShown', cardId: 'y' })
  })
})
