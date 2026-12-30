import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

function makeView(over: Partial<PlayerView> = {}): PlayerView {
  return {
    me: 'ana',
    version: 1,
    players: [
      { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 2 },
      { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 5 },
    ],
    hand: [
      { id: 'c1', kind: 'fuego' },
      { id: 'c2', kind: 'escudo' },
    ],
    deckCount: 30,
    discard: [],
    table: [],
    ...over,
  }
}

function setup(view = makeView()) {
  const send = vi.fn()
  render(<GameTable view={view} send={send} onLeave={vi.fn()} onRename={vi.fn()} />)
  return { send, user: userEvent.setup() }
}

describe('GameTable', () => {
  it('shows my hand with real card faces', () => {
    setup()
    const hand = screen.getByRole('region', { name: /mi mano/i })
    expect(within(hand).getByAltText('Fuego')).toBeInTheDocument()
    expect(within(hand).getByAltText('Escudo')).toBeInTheDocument()
  })

  it('shows every player with how many cards they hold', () => {
    setup()
    expect(within(screen.getByRole('banner')).getByText('Bob')).toBeInTheDocument()
    expect(screen.getByText('5 cartas')).toBeInTheDocument()
  })

  describe('leaving', () => {
    afterEach(() => vi.restoreAllMocks())
    const leaveWith = async (view: PlayerView, answer: boolean) => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(answer)
      const onLeave = vi.fn()
      render(<GameTable view={view} send={vi.fn()} onLeave={onLeave} onRename={vi.fn()} />)
      await userEvent.click(screen.getByRole('button', { name: /salir/i }))
      return { confirm, onLeave }
    }

    it.each([true, false])('asks first when I have cards, because I would lose them (answer: %s)', async (answer) => {
      const { confirm, onLeave } = await leaveWith(makeView(), answer)
      expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('2 cartas'))
      expect(onLeave).toHaveBeenCalledTimes(answer ? 1 : 0)
    })

    it('does not ask when I have no cards', async () => {
      const { confirm, onLeave } = await leaveWith(makeView({ hand: [] }), false)
      expect(confirm).not.toHaveBeenCalled()
      expect(onLeave).toHaveBeenCalledOnce()
    })
  })

  describe('removing an absent player', () => {
    afterEach(() => vi.restoreAllMocks())
    const bobIs = (over: Partial<PlayerView['players'][number]>) => {
      const [ana, bob] = makeView().players
      return makeView({ players: [ana, { ...bob, ...over }] })
    }
    const remove = () => screen.queryByRole('button', { name: 'Sacar a Bob' })

    it('is not offered for connected players', () => {
      setup()
      expect(screen.queryByRole('button', { name: /^sacar/i })).toBeNull()
    })

    it.each([
      [5, true, 'Sus 5 cartas quedarán'],
      [1, true, 'Su carta quedará'],
      [0, true, 'Se liberará su lugar'],
      [5, false, 'Bob'],
    ])('always asks first (%i cards, answer: %s)', async (handCount, answer, text) => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(answer)
      const { send, user } = setup(bobIs({ connected: false, handCount }))
      await user.click(remove()!)
      expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(text))
      if (answer) expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'removePlayer', playerId: 'bob' })
      else expect(send).not.toHaveBeenCalled()
    })
  })

  it('draws a card when clicking the deck', async () => {
    const { send, user } = setup()
    await user.click(screen.getByRole('button', { name: /mazo \(30\)/i }))
    expect(send).toHaveBeenCalledWith({ type: 'draw', count: 1 })
  })

  it('plays a selected hand card face down', async () => {
    const { send, user } = setup()
    await user.click(screen.getByAltText('Fuego'))
    await user.click(screen.getByRole('button', { name: /jugar boca abajo/i }))
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'play', cardId: 'c1', faceUp: false }),
    )
  })

  it('discards a selected hand card', async () => {
    const { send, user } = setup()
    await user.click(screen.getByAltText('Escudo'))
    await user.click(screen.getByRole('button', { name: /^descartar$/i }))
    expect(send).toHaveBeenCalledWith({ type: 'discard', cardId: 'c2' })
  })

  it('renders face-down table cards as the card back', () => {
    setup(makeView({ table: [{ id: 'c9', x: 0.5, y: 0.5, faceUp: false, rotation: 0 }] }))
    const table = screen.getByRole('region', { name: /mesa/i })
    expect(within(table).getByAltText('Carta boca abajo')).toBeInTheDocument()
  })

  it('flips a selected table card', async () => {
    const { send, user } = setup(
      makeView({ table: [{ id: 'c9', x: 0.5, y: 0.5, faceUp: false, rotation: 0 }] }),
    )
    await user.click(screen.getByAltText('Carta boca abajo'))
    await user.click(screen.getByRole('button', { name: /voltear/i }))
    expect(send).toHaveBeenCalledWith({ type: 'flip', cardId: 'c9' })
  })

  describe('rotating a selected table card', () => {
    const rotated = (rotation: number) =>
      makeView({ table: [{ id: 'c9', x: 0.5, y: 0.5, faceUp: false, rotation }] })

    it('turns it 15° per click and keeps it selected, to go on turning', async () => {
      const { send, user } = setup(rotated(0))
      await user.click(screen.getByRole('button', { name: 'Carta boca abajo' }))
      await user.click(screen.getByRole('button', { name: 'Girar a la izquierda' }))
      await user.click(screen.getByRole('button', { name: 'Girar a la derecha' }))
      expect(send.mock.calls).toEqual([
        [{ type: 'rotate', cardId: 'c9', by: -15 }],
        [{ type: 'rotate', cardId: 'c9', by: 15 }],
      ])
    })

    it.each([
      [0, 90],
      [30, 60],
      [-15, 15],
      [450, 90],
    ])('"Girar" goes to the next right angle: from %i° by %i°', async (rotation, by) => {
      const { send, user } = setup(rotated(rotation))
      await user.click(screen.getByRole('button', { name: 'Carta boca abajo' }))
      await user.click(screen.getByRole('button', { name: 'Girar' }))
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'rotate', cardId: 'c9', by })
    })
  })

  describe('draw control', () => {
    it('draws 1 card by default', async () => {
      const { send, user } = setup()
      expect(screen.getByLabelText(/cartas a robar/i)).toHaveValue(1)
      await user.click(screen.getByRole('button', { name: /^robar$/i }))
      expect(send).toHaveBeenCalledWith({ type: 'draw', count: 1 })
    })

    it.each([2, 3])('draws %i cards when the amount is changed', async (count) => {
      const { send, user } = setup()
      const input = screen.getByLabelText(/cartas a robar/i)
      await user.clear(input)
      await user.type(input, String(count))
      await user.click(screen.getByRole('button', { name: /^robar$/i }))
      expect(send).toHaveBeenCalledWith({ type: 'draw', count })
    })

    it('does not send anything for an invalid amount', async () => {
      const { send, user } = setup()
      await user.clear(screen.getByLabelText(/cartas a robar/i))
      await user.click(screen.getByRole('button', { name: /^robar$/i }))
      expect(send).not.toHaveBeenCalled()
    })

    it('is disabled when the deck is empty', () => {
      setup(makeView({ deckCount: 0 }))
      expect(screen.getByRole('button', { name: /^robar$/i })).toBeDisabled()
    })
  })

  it('does not deal with an invalid amount', async () => {
    const { send, user } = setup()
    await user.clear(screen.getByLabelText(/cartas por jugador/i))
    await user.click(screen.getByRole('button', { name: /repartir/i }))
    expect(send).not.toHaveBeenCalled()
  })

  it('table cards are buttons named after the card (or hidden when face down)', () => {
    setup(
      makeView({
        table: [
          { id: 'c8', x: 0.2, y: 0.5, faceUp: true, rotation: 0, kind: 'bomba' },
          { id: 'c9', x: 0.5, y: 0.5, faceUp: false, rotation: 0 },
        ],
      }),
    )
    const table = screen.getByRole('region', { name: /mesa/i })
    expect(within(table).getByRole('button', { name: 'Bomba' })).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Carta boca abajo' })).toBeInTheDocument()
  })

  it('selects a table card with the keyboard', async () => {
    const { send, user } = setup(
      makeView({ table: [{ id: 'c9', x: 0.5, y: 0.5, faceUp: false, rotation: 0 }] }),
    )
    const card = screen.getByRole('button', { name: 'Carta boca abajo' })
    card.focus()
    await user.keyboard('{Enter}')
    expect(card).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /voltear/i }))
    expect(send).toHaveBeenCalledWith({ type: 'flip', cardId: 'c9' })
  })

  it('deals N cards to everyone', async () => {
    const { send, user } = setup()
    const input = screen.getByLabelText(/cartas por jugador/i)
    await user.clear(input)
    await user.type(input, '4')
    await user.click(screen.getByRole('button', { name: /repartir/i }))
    expect(send).toHaveBeenCalledWith({ type: 'deal', count: 4 })
  })

  it('takes a card from the discard pile into my hand', async () => {
    const { send, user } = setup(makeView({ discard: [{ id: 'c7', kind: 'libros' }] }))
    await user.click(screen.getByRole('button', { name: /descarte \(1\)/i }))
    await user.click(screen.getByAltText('Libros'))
    await user.click(screen.getByRole('button', { name: /a mi mano/i }))
    expect(send).toHaveBeenCalledWith({ type: 'takeToHand', cardId: 'c7' })
  })

  it('does not let me touch a card until the server has said which one it is', () => {
    const card = { id: 'deck-40', x: 0.5, y: 0.5, faceUp: false, rotation: 0 }
    setup(makeView({ table: [{ ...card, provisional: true }] }))
    expect(screen.getByLabelText('Carta boca abajo')).toHaveAttribute('inert')
  })
})
