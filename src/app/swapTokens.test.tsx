import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Tokens } from '../shared/tokens'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const player = (name: string, seat: number, tokens?: Tokens) => ({
  id: name.toLowerCase(), name, seat, connected: true, handCount: 0, tokens,
})
const bob = player('Bob', 1, { orb: 5, gem: 2 })
const caro = player('Caro', 2)

async function openMenu(others: PlayerView['players'], mine?: Tokens, game: PlayerView['game'] = 'expansion') {
  const send = vi.fn()
  const players = [player('Ana', 0, mine), ...others]
  const view: PlayerView = { me: 'ana', version: 1, game, players, hand: [], deckCount: 50, discard: [], table: [] }
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /^Mis orbes y gemas/ }))
  return { send, user }
}
const option = () => screen.queryByRole('menuitem', { name: 'Intercambiar todo con…' })

it('asks with whom, showing what each one has', async () => {
  const { send, user } = await openMenu([bob, caro])
  await user.click(option()!)
  const dialog = within(screen.getByRole('dialog', { name: 'Intercambiar orbes y gemas' }))
  const confirm = dialog.getByRole('button', { name: 'Intercambiar' })
  expect(confirm).toBeDisabled() // nobody chosen yet
  await user.click(dialog.getByRole('radio', { name: 'Bob (orbes: 5, gemas: 2)' }))
  await user.click(confirm)
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'swapTokens', with: 'bob' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('with only one other player, they are already chosen', async () => {
  const { user } = await openMenu([bob])
  await user.click(option()!)
  expect(screen.getByRole('radio', { name: /^Bob/ })).toBeChecked()
})

it('"Cancelar" swaps nothing', async () => {
  const { send, user } = await openMenu([bob])
  await user.click(option()!)
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(send).not.toHaveBeenCalled()
})

it.each<[string, PlayerView['players'], Tokens | undefined, boolean]>([
  ['somebody else has some', [bob, caro], undefined, true],
  ['only I have some', [caro], { orb: 1, gem: 0 }, true],
  ['nobody has any', [caro], undefined, false],
  ['I am alone', [], { orb: 1, gem: 0 }, false],
])('can be used if there is something to swap: %s', async (_, others, mine, enabled) => {
  await openMenu(others, mine)
  expect(option()!.getAttribute('aria-disabled') !== 'true').toBe(enabled)
})

it('is not in the menu of the base game', async () => {
  await openMenu([bob], undefined, 'base')
  expect(option()).toBeNull()
})
