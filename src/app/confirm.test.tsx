import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const ana = { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 2 }
const bob = { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 5 }
const base: PlayerView = {
  me: 'ana',
  version: 1,
  players: [ana, bob],
  hand: [
    { id: 'c1', kind: 'fuego' },
    { id: 'c2', kind: 'escudo' },
  ],
  deckCount: 33,
  discard: [],
  table: [],
}
const thirsty = { ...ana, barrierCount: 0, tokens: { orb: 0, gem: 3 } }
const absentBob = { ...bob, connected: false }

function setup(over: Partial<PlayerView> = {}) {
  const [send, onLeave] = [vi.fn(), vi.fn()]
  const page = (v: Partial<PlayerView>) => (
    <GameTable view={{ ...base, ...v }} send={send} onLeave={onLeave} onRename={vi.fn()} />
  )
  const { rerender } = render(page(over))
  return { send, onLeave, user: userEvent.setup(), update: (v: Partial<PlayerView>) => rerender(page(v)) }
}
type User = ReturnType<typeof userEvent.setup>
const dialog = () => screen.queryByRole('alertdialog')
const button = (name: string) => within(dialog()!).getByRole('button', { name })

const ask = {
  leave: (user: User) => user.click(screen.getByRole('button', { name: /Salir/ })),
  remove: (user: User) => user.click(screen.getByRole('button', { name: 'Sacar a Bob' })),
  async reset(user: User) {
    await user.click(screen.getByRole('button', { name: 'Opciones' }))
    await user.click(screen.getByRole('menuitem', { name: 'Reiniciar' }))
  },
  async beer(user: User) {
    await user.click(screen.getByRole('button', { name: /^Mis orbes y gemas/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Tomar cerveza (3 gemas)' }))
  },
}

describe('actions that ask first', () => {
  it.each([
    ['reset', {}, '¿Reiniciar la partida?', 'Reiniciar', { type: 'reset' }],
    ['remove', { players: [ana, absentBob] }, '¿Sacar a Bob?', 'Sacar', { type: 'removePlayer', playerId: 'bob' }],
    ['beer', { players: [thirsty, bob] }, '¿Tomar la cerveza?', 'Tomar cerveza', { type: 'drinkBeer' }],
  ] as const)('%s: only its button does it', async (what, over, title, confirm, action) => {
    const { send, user } = setup({ ...over, players: 'players' in over ? [...over.players] : base.players })
    await ask[what](user)
    expect(dialog()).toHaveAccessibleName(title)
    expect(dialog()).toHaveAccessibleDescription()
    await user.click(button('Cancelar'))
    expect(dialog()).toBeNull()
    expect(send).not.toHaveBeenCalled()

    await ask[what](user)
    await user.click(button(confirm))
    expect(dialog()).toBeNull()
    expect(send).toHaveBeenCalledExactlyOnceWith(action)
  })

  it('leave: only its button does it', async () => {
    const { onLeave, user } = setup()
    await ask.leave(user)
    expect(dialog()).toHaveAccessibleName('¿Salir de la partida?')
    await user.click(button('Cancelar'))
    expect(onLeave).not.toHaveBeenCalled()
    await ask.leave(user)
    await user.click(button('Salir'))
    expect(onLeave).toHaveBeenCalledOnce()
  })

  it('leave: does not ask if I have nothing to lose', async () => {
    const { onLeave, user } = setup({ hand: [], players: [{ ...ana, handCount: 0 }, bob] })
    await ask.leave(user)
    expect(dialog()).toBeNull()
    expect(onLeave).toHaveBeenCalledOnce()
  })
})

describe('what I would lose', () => {
  const gem = { orb: 0, gem: 1 }
  it.each([
    [2, {}, 'Tus 2 cartas quedarán boca abajo en la mesa y se liberará tu lugar.'],
    [1, {}, 'Tu carta quedará boca abajo en la mesa y se liberará tu lugar.'],
    [2, { barrierCount: 2 }, 'Tus 2 cartas y tus barreras quedarán boca abajo en la mesa y se liberará tu lugar.'],
    [0, { tokens: gem }, 'Perderás tus orbes y gemas y se liberará tu lugar.'],
  ])('leaving with %i cards and %o', async (n, over, text) => {
    const { user } = setup({ hand: base.hand.slice(0, n), players: [{ ...ana, ...over }, bob] })
    await ask.leave(user)
    expect(dialog()).toHaveAccessibleDescription(text)
  })

  it.each([
    [{ handCount: 5 }, 'Sus 5 cartas quedarán boca abajo en la mesa y se liberará su lugar.'],
    [{ handCount: 1 }, 'Su carta quedará boca abajo en la mesa y se liberará su lugar.'],
    [{ handCount: 0 }, 'Se liberará su lugar.'],
    [{ handCount: 0, tokens: gem }, 'Se liberará su lugar. También perderá sus orbes y gemas.'],
  ])('removing somebody with %o', async (over, text) => {
    const { user } = setup({ players: [ana, { ...absentBob, ...over }] })
    await ask.remove(user)
    expect(dialog()).toHaveAccessibleDescription(text)
  })
})

describe('the game goes on behind the question', () => {
  it('its text is always up to date', async () => {
    const { user, update } = setup()
    await ask.leave(user)
    update({ hand: base.hand.slice(0, 1) })
    expect(dialog()).toHaveAccessibleDescription(/^Tu carta quedará/)
  })

  it.each([
    ['remove', 'the player comes back', { players: [ana, absentBob] }, { players: [ana, bob] }],
    ['remove', 'the player is already out', { players: [ana, absentBob] }, { players: [ana] }],
    ['beer', 'somebody else wins', { players: [thirsty, bob] }, { players: [thirsty, bob], winner: { id: 'bob', name: 'Bob' } }],
    ['beer', 'I lose a gem', { players: [thirsty, bob] }, { players: [{ ...thirsty, tokens: { orb: 0, gem: 2 } }, bob] }],
  ] as const)('%s: closes if %s, and does not open again by itself', async (what, _, before, after) => {
    const { send, user, update } = setup(before as unknown as Partial<PlayerView>)
    await ask[what](user)
    expect(dialog()).not.toBeNull()
    update(after as unknown as Partial<PlayerView>)
    expect(dialog()).toBeNull()
    update(before as unknown as Partial<PlayerView>)
    expect(dialog()).toBeNull()
    expect(send).not.toHaveBeenCalled()
  })
})
