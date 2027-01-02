import { beforeEach, describe, expect, it } from 'vitest'
import { assignSeats, applyAction, createGame, dropMissing, type GameState } from './game'
import { lifeGemsOf } from './cards'
import { createRng, type Rng } from './rng'
import { AREA_SIZE, areaOf } from './seats'
import { viewFor } from './view'

// Test helper: apply an action and assert it succeeded.
function act(state: GameState, actor: string, action: Parameters<typeof applyAction>[2], rng: Rng) {
  const result = applyAction(state, actor, action, rng)
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`)
  return result.state
}

/** Every card must live in exactly one zone — the core invariant of the game. */
function allCardIds(s: GameState): string[] {
  return [
    ...s.deck,
    ...s.discard,
    ...Object.values(s.hands).flat(),
    ...s.table.map((c) => c.id),
    ...Object.values(s.peeks ?? {}).flat(),
  ]
}

describe('createGame', () => {
  it('starts with all 40 cards in the deck and nobody seated', () => {
    const s = createGame(createRng(1))
    expect(s.deck).toHaveLength(40)
    expect(Object.keys(s.cards)).toHaveLength(40)
    expect(s.discard).toEqual([])
    expect(s.table).toEqual([])
    expect(s.players).toEqual([])
  })

  it('uses the deck of the chosen game', () => {
    expect(createGame(createRng(1)).game).toBe('base')
    const s = createGame(createRng(1), 'expansion')
    expect(s.game).toBe('expansion')
    expect(s.deck).toHaveLength(50)
    expect(Object.values(s.cards)).toContain('cofre')
  })

  it('keeps that deck when a new game starts', () => {
    const rng = createRng(1)
    let s = act(createGame(rng, 'expansion'), 'ana', { type: 'join', name: 'Ana' }, rng)
    s = act(s, 'ana', { type: 'start' }, rng)
    expect(s.game).toBe('expansion')
    expect(new Set(allCardIds(s)).size + s.barriers!.ana.length).toBe(50)
    expect(act(s, 'ana', { type: 'reset' }, rng).deck).toHaveLength(50)
  })

  it('assigns card ids randomly so an id does not reveal the card kind', () => {
    const a = createGame(createRng(1))
    const b = createGame(createRng(2))
    expect(a.cards.c1).toBeDefined()
    const kindsA = Object.keys(a.cards).map((id) => a.cards[id])
    const kindsB = Object.keys(b.cards).map((id) => b.cards[id])
    expect(kindsA).not.toEqual(kindsB)
  })
})

describe('applyAction', () => {
  let rng: Rng
  let s: GameState

  beforeEach(() => {
    rng = createRng(123)
    s = createGame(rng)
    s = act(s, 'ana', { type: 'join', name: 'Ana' }, rng)
    s = act(s, 'bob', { type: 'join', name: 'Bob' }, rng)
  })

  it('never mutates the previous state', () => {
    const before = structuredClone(s)
    act(s, 'ana', { type: 'draw', count: 3 }, rng)
    expect(s).toEqual(before)
  })

  describe('join / leave / rename', () => {
    it('seats players in join order with an empty hand', () => {
      expect(s.players.map((p) => p.name)).toEqual(['Ana', 'Bob'])
      expect(s.hands.ana).toEqual([])
    })

    it('re-joining marks the player connected again and keeps their hand', () => {
      s = act(s, 'ana', { type: 'draw', count: 2 }, rng)
      s = act(s, 'ana', { type: 'leave' }, rng)
      expect(s.players[0].connected).toBe(false)
      expect(s.hands.ana).toHaveLength(2)
      s = act(s, 'ana', { type: 'join', name: 'Ana 2' }, rng)
      expect(s.players).toHaveLength(2)
      expect(s.players[0]).toMatchObject({ connected: true, name: 'Ana 2' })
      expect(s.hands.ana).toHaveLength(2)
    })

    describe('seats', () => {
      const seats = () => Object.fromEntries(s.players.map((p) => [p.id, p.seat]))
      const join = (id: string) => applyAction(s, id, { type: 'join', name: id }, rng)
      const fillRoom = () => {
        for (const id of ['caro', 'dani']) s = act(s, id, { type: 'join', name: id }, rng)
      }

      it('gives each player the first free seat', () => {
        fillRoom()
        expect(seats()).toEqual({ ana: 0, bob: 1, caro: 2, dani: 3 })
      })

      it('refuses a fifth player', () => {
        fillRoom()
        expect(join('eva')).toEqual({ ok: false, error: 'La sala está llena' })
      })

      it('keeps the seat of someone who reconnects, even if the room is full', () => {
        fillRoom()
        s = act(s, 'bob', { type: 'leave' }, rng)
        s = act(s, 'bob', { type: 'join', name: 'Bob' }, rng)
        expect(seats().bob).toBe(1)
      })

      it('does not touch an absent player while there are free seats', () => {
        s = act(s, 'ana', { type: 'leave' }, rng)
        s = act(s, 'caro', { type: 'join', name: 'Caro' }, rng)
        expect(seats()).toEqual({ ana: 0, bob: 1, caro: 2 })
      })

      it('in a full room, gives the seat of an absent player without cards', () => {
        fillRoom()
        s = act(s, 'bob', { type: 'leave' }, rng)
        s = act(s, 'eva', { type: 'join', name: 'Eva' }, rng)
        expect(seats()).toEqual({ ana: 0, eva: 1, caro: 2, dani: 3 })
        expect(s.hands).not.toHaveProperty('bob')
        expect(join('bob').ok).toBe(false) // came back too late
      })

      it('keeps the seat of an absent player who has cards, until a reset', () => {
        fillRoom()
        s = act(s, 'bob', { type: 'draw', count: 1 }, rng)
        s = act(s, 'bob', { type: 'leave' }, rng)
        expect(join('eva').ok).toBe(false)
        s = act(s, 'ana', { type: 'reset' }, rng)
        expect(join('eva').ok).toBe(true)
      })

      it('assignSeats gives seats to the players of rooms saved before they existed', () => {
        const players = s.players.map((p) => ({ ...p, seat: undefined })) as unknown as GameState['players']
        s = assignSeats({ ...s, players })
        expect(seats()).toEqual({ ana: 0, bob: 1 })
        expect(assignSeats(s)).toBe(s) // nothing to do
      })
    })

    describe('giveUpSeat (leaving for good)', () => {
      it('frees the seat, and leaves the hand face down in the area of the player', () => {
        s = act(s, 'bob', { type: 'draw', count: 8 }, rng)
        const hand = [...s.hands.bob]
        s = act(s, 'bob', { type: 'giveUpSeat' }, rng)
        expect(s.players.map((p) => p.id)).toEqual(['ana'])
        expect(s.hands).not.toHaveProperty('bob')
        expect(s.table.map((c) => c.id)).toEqual(hand)
        const area = areaOf(1)
        for (const c of s.table) {
          expect(c).toMatchObject({ faceUp: false, rotation: 0 })
          expect(c.x > area.x && c.x < area.x + AREA_SIZE && c.y > area.y && c.y < area.y + AREA_SIZE).toBe(true)
        }
        expect(new Set(s.table.map((c) => `${c.x},${c.y}`)).size).toBe(8)
        expect(new Set(allCardIds(s)).size).toBe(40)
      })

      it('gives back the cards they were looking at', () => {
        const deck = [...s.deck]
        s = act(s, 'bob', { type: 'peekDeck', count: 3 }, rng)
        s = act(s, 'bob', { type: 'giveUpSeat' }, rng)
        expect(s.deck).toEqual(deck)
        expect(s.peeks).toEqual({})
      })

      it('leaves the seat for the next player, and coming back is like joining for the first time', () => {
        s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
        s = act(s, 'ana', { type: 'giveUpSeat' }, rng)
        s = act(s, 'caro', { type: 'join', name: 'Caro' }, rng)
        s = act(s, 'ana', { type: 'join', name: 'Ana' }, rng)
        expect(s.players.map((p) => [p.id, p.seat])).toEqual([['bob', 1], ['caro', 0], ['ana', 2]])
        expect(s.hands.ana).toEqual([])
      })
    })

    describe('removePlayer (someone who left without giving up their seat)', () => {
      const remove = (actor: string, playerId: string) => applyAction(s, actor, { type: 'removePlayer', playerId }, rng)

      it('is the same as if they had left for good', () => {
        s = act(s, 'bob', { type: 'draw', count: 3 }, rng)
        s = act(s, 'bob', { type: 'leave' }, rng)
        const left = act(s, 'bob', { type: 'giveUpSeat' }, rng)
        const removed = remove('ana', 'bob')
        expect(removed).toEqual({ ok: true, state: left })
        expect(left.table).toHaveLength(3)
      })

      it.each(['bob', 'ana', 'nobody'])('does nothing to anyone connected, or not in the room (%s)', (target) => {
        expect(remove('ana', target).ok).toBe(false)
      })

      it('lets them join again, and pick up their cards', () => {
        s = act(s, 'bob', { type: 'draw', count: 1 }, rng)
        const [cardId] = s.hands.bob
        s = act(s, 'bob', { type: 'leave' }, rng)
        s = act(s, 'ana', { type: 'removePlayer', playerId: 'bob' }, rng)
        s = act(s, 'bob', { type: 'join', name: 'Bob' }, rng)
        s = act(s, 'bob', { type: 'takeToHand', cardId }, rng)
        expect(s.hands.bob).toEqual([cardId])
      })
    })

    describe('dropMissing (the server restarted and saw nobody leave)', () => {
      const connected = (state: GameState) => state.players.filter((p) => p.connected).map((p) => p.id)

      it('disconnects players without an open socket, so they are not dealt cards', () => {
        s = act(s, 'bob', { type: 'draw', count: 1 }, rng)
        s = dropMissing(s, new Set(['ana']))
        expect(connected(s)).toEqual(['ana'])
        s = act(s, 'ana', { type: 'deal', count: 1 }, rng)
        expect(s.hands.ana).toHaveLength(1)
        expect(s.hands.bob).toHaveLength(1) // keeps the hand they had
      })

      it('gives back the cards they were looking at', () => {
        const deck = [...s.deck]
        s = act(s, 'ana', { type: 'peekDeck', count: 3 }, rng)
        s = dropMissing(s, new Set())
        expect(s.deck).toEqual(deck)
        expect(connected(s)).toEqual([])
      })

      it('returns the same state if nobody is missing, so nothing has to be saved', () => {
        expect(dropMissing(s, new Set(['ana', 'bob']))).toBe(s)
        const gone = dropMissing(s, new Set(['ana']))
        expect(gone.version).toBe(s.version + 1)
        expect(dropMissing(gone, new Set(['ana']))).toBe(gone)
      })
    })

    it('renames a player', () => {
      s = act(s, 'bob', { type: 'rename', name: 'Roberto' }, rng)
      expect(s.players[1].name).toBe('Roberto')
    })

    it('rejects actions from players who are not seated', () => {
      const r = applyAction(s, 'ghost', { type: 'draw', count: 1 }, rng)
      expect(r).toEqual({ ok: false, error: 'No estás en esta partida' })
    })
  })

  describe('draw', () => {
    it.each([1, 2, 3])('drawing %i card(s) puts exactly that many in my hand', (count) => {
      s = act(s, 'ana', { type: 'draw', count }, rng)
      expect(s.hands.ana).toHaveLength(count)
      expect(s.deck).toHaveLength(40 - count)
    })

    it('only the drawing player gets cards', () => {
      s = act(s, 'ana', { type: 'draw', count: 2 }, rng)
      expect(s.hands.bob).toHaveLength(0)
    })

    it('adds to the cards already in hand', () => {
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      s = act(s, 'ana', { type: 'draw', count: 2 }, rng)
      expect(s.hands.ana).toHaveLength(3)
    })

    it('can draw the whole deck', () => {
      s = act(s, 'ana', { type: 'draw', count: 40 }, rng)
      expect(s.hands.ana).toHaveLength(40)
      expect(s.deck).toEqual([])
    })

    it('moves cards from the top of the deck (end of array) into the hand', () => {
      const top = s.deck.slice(-2).reverse()
      s = act(s, 'ana', { type: 'draw', count: 2 }, rng)
      expect(s.hands.ana).toEqual(top)
      expect(s.deck).toHaveLength(38)
    })

    it('fails without changing anything when the deck does not have enough cards', () => {
      const r = applyAction(s, 'ana', { type: 'draw', count: 41 }, rng)
      expect(r).toEqual({ ok: false, error: 'No quedan tantas cartas en el mazo' })
    })
  })

  describe('deal', () => {
    it.each([1, 2, 5])('dealing %i gives every player exactly that many', (count) => {
      s = act(s, 'ana', { type: 'deal', count }, rng)
      expect(s.hands.ana).toHaveLength(count)
      expect(s.hands.bob).toHaveLength(count)
      expect(s.deck).toHaveLength(40 - count * 2)
    })

    it('fails when there are not enough cards for everyone', () => {
      const r = applyAction(s, 'ana', { type: 'deal', count: 21 }, rng)
      expect(r).toEqual({ ok: false, error: 'No hay cartas para repartir tantas' })
    })

    it('deals round-robin to every connected player', () => {
      s = act(s, 'ana', { type: 'deal', count: 5 }, rng)
      expect(s.hands.ana).toHaveLength(5)
      expect(s.hands.bob).toHaveLength(5)
      expect(s.deck).toHaveLength(30)
    })

    it('skips disconnected players', () => {
      s = act(s, 'bob', { type: 'leave' }, rng)
      s = act(s, 'ana', { type: 'deal', count: 3 }, rng)
      expect(s.hands.bob).toHaveLength(0)
      expect(s.hands.ana).toHaveLength(3)
    })
  })

  describe('shuffle', () => {
    it('reorders the deck without changing its contents', () => {
      const before = [...s.deck]
      s = act(s, 'ana', { type: 'shuffle' }, rng)
      expect(s.deck).not.toEqual(before)
      expect([...s.deck].sort()).toEqual([...before].sort())
    })
  })

  describe('play / move / flip', () => {
    let cardId: string

    beforeEach(() => {
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      cardId = s.hands.ana[0]
    })

    it('plays a card from hand to the table at a position, face up or down', () => {
      s = act(s, 'ana', { type: 'play', cardId, x: 0.5, y: 0.25, faceUp: false }, rng)
      expect(s.hands.ana).toEqual([])
      expect(s.table).toEqual([{ id: cardId, x: 0.5, y: 0.25, faceUp: false, rotation: 0 }])
    })

    it("cannot play a card that is not in the actor's hand", () => {
      const r = applyAction(s, 'bob', { type: 'play', cardId, x: 0, y: 0, faceUp: true }, rng)
      expect(r.ok).toBe(false)
    })

    it('moves a table card and brings it to the front (end of array)', () => {
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      const other = s.hands.ana.at(-1)!
      s = act(s, 'ana', { type: 'play', cardId, x: 0.1, y: 0.1, faceUp: true }, rng)
      s = act(s, 'ana', { type: 'play', cardId: other, x: 0.2, y: 0.2, faceUp: true }, rng)
      s = act(s, 'bob', { type: 'move', cardId, x: 0.9, y: 0.8 }, rng)
      expect(s.table.at(-1)).toMatchObject({ id: cardId, x: 0.9, y: 0.8 })
    })

    it('flips a table card', () => {
      s = act(s, 'ana', { type: 'play', cardId, x: 0, y: 0, faceUp: false }, rng)
      s = act(s, 'bob', { type: 'flip', cardId }, rng)
      expect(s.table[0].faceUp).toBe(true)
    })

    it('adds up the turns of a table card, whoever makes them', () => {
      s = act(s, 'ana', { type: 'play', cardId, x: 0, y: 0, faceUp: true }, rng)
      s = act(s, 'ana', { type: 'rotate', cardId, by: 90 }, rng)
      s = act(s, 'bob', { type: 'rotate', cardId, by: -15 }, rng)
      expect(s.table[0].rotation).toBe(75)
    })

    it('keeps counting past a full turn, so the client never animates the long way back', () => {
      s = act(s, 'ana', { type: 'play', cardId, x: 0, y: 0, faceUp: true }, rng)
      for (let i = 0; i < 5; i++) s = act(s, 'ana', { type: 'rotate', cardId, by: 90 }, rng)
      expect(s.table[0].rotation).toBe(450)
    })

    it('forgets the rotation when the card leaves the table', () => {
      const play = { type: 'play', cardId, x: 0, y: 0, faceUp: true } as const
      s = act(s, 'ana', play, rng)
      s = act(s, 'ana', { type: 'rotate', cardId, by: 45 }, rng)
      s = act(s, 'ana', { type: 'takeToHand', cardId }, rng)
      s = act(s, 'ana', play, rng)
      expect(s.table[0].rotation).toBe(0)
    })

    it('does not rotate a card that is not on the table', () => {
      expect(applyAction(s, 'ana', { type: 'rotate', cardId, by: 15 }, rng).ok).toBe(false)
    })
  })

  describe('discard / takeToHand / returnToDeck', () => {
    let cardId: string

    beforeEach(() => {
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      cardId = s.hands.ana[0]
    })

    it('discards from hand onto the top of the discard pile', () => {
      s = act(s, 'ana', { type: 'discard', cardId }, rng)
      expect(s.discard).toEqual([cardId])
      expect(s.hands.ana).toEqual([])
    })

    it('discards from the table', () => {
      s = act(s, 'ana', { type: 'play', cardId, x: 0, y: 0, faceUp: true }, rng)
      s = act(s, 'bob', { type: 'discard', cardId }, rng)
      expect(s.table).toEqual([])
      expect(s.discard).toEqual([cardId])
    })

    it("cannot discard a card from another player's hand", () => {
      expect(applyAction(s, 'bob', { type: 'discard', cardId }, rng).ok).toBe(false)
    })

    it('takes a card from the table into hand', () => {
      s = act(s, 'ana', { type: 'play', cardId, x: 0, y: 0, faceUp: true }, rng)
      s = act(s, 'bob', { type: 'takeToHand', cardId }, rng)
      expect(s.hands.bob).toEqual([cardId])
      expect(s.table).toEqual([])
    })

    it('takes any card from the discard pile into hand (Libros)', () => {
      s = act(s, 'ana', { type: 'discard', cardId }, rng)
      s = act(s, 'bob', { type: 'takeToHand', cardId }, rng)
      expect(s.hands.bob).toEqual([cardId])
      expect(s.discard).toEqual([])
    })

    it('returns a card to the top or bottom of the deck (Intuición)', () => {
      s = act(s, 'ana', { type: 'returnToDeck', cardId, position: 'bottom' }, rng)
      expect(s.deck[0]).toBe(cardId)
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      const top = s.hands.ana[0]
      s = act(s, 'ana', { type: 'returnToDeck', cardId: top, position: 'top' }, rng)
      expect(s.deck.at(-1)).toBe(top)
    })
  })

  describe('recycleDiscard', () => {
    /** Ana draws `count` cards and discards them all. */
    function discardSome(count: number) {
      s = act(s, 'ana', { type: 'draw', count }, rng)
      for (const cardId of s.hands.ana) s = act(s, 'ana', { type: 'discard', cardId }, rng)
    }

    it('turns the whole discard pile into a new shuffled deck when the deck is empty', () => {
      discardSome(40)
      const pile = s.discard
      s = act(s, 'bob', { type: 'recycleDiscard' }, rng)
      expect(s.discard).toEqual([])
      expect(s.deck.toSorted()).toEqual(pile.toSorted())
      // The pile was public, so its order must not survive in either direction.
      expect(s.deck).not.toEqual(pile)
      expect(s.deck).not.toEqual(pile.toReversed())
    })

    it('goes below the cards left in the deck, which keep their order', () => {
      discardSome(10)
      const { deck: left, discard: pile } = s
      s = act(s, 'ana', { type: 'recycleDiscard' }, rng)
      expect(s.deck.slice(pile.length)).toEqual(left) // the top is the end
      expect(s.deck.slice(0, pile.length).toSorted()).toEqual(pile.toSorted())
      expect(s.deck.slice(0, pile.length)).not.toEqual(pile)
    })

    it('fails when the discard pile is empty', () => {
      expect(applyAction(s, 'ana', { type: 'recycleDiscard' }, rng).ok).toBe(false)
    })
  })

  describe('reset', () => {
    it('gathers every card back into a shuffled deck, keeping players', () => {
      s = act(s, 'ana', { type: 'deal', count: 4 }, rng)
      s = act(s, 'ana', { type: 'play', cardId: s.hands.ana[0], x: 0, y: 0, faceUp: true }, rng)
      s = act(s, 'bob', { type: 'discard', cardId: s.hands.bob[0] }, rng)
      s = act(s, 'ana', { type: 'reset' }, rng)
      expect(s.deck).toHaveLength(40)
      expect(s.table).toEqual([])
      expect(s.discard).toEqual([])
      expect(s.hands).toEqual({ ana: [], bob: [] })
      expect(s.players).toHaveLength(2)
    })
  })

  it('keeps every card in exactly one zone through a sequence of actions', () => {
    s = act(s, 'ana', { type: 'deal', count: 5 }, rng)
    s = act(s, 'ana', { type: 'play', cardId: s.hands.ana[0], x: 0.3, y: 0.3, faceUp: true }, rng)
    s = act(s, 'bob', { type: 'discard', cardId: s.hands.bob[0] }, rng)
    s = act(s, 'bob', { type: 'takeToHand', cardId: s.table[0].id }, rng)
    s = act(s, 'ana', { type: 'shuffle' }, rng)
    const ids = allCardIds(s)
    expect(ids).toHaveLength(40)
    expect(new Set(ids).size).toBe(40)
  })

  it('increments the version on every successful action', () => {
    const v = s.version
    s = act(s, 'ana', { type: 'shuffle' }, rng)
    expect(s.version).toBe(v + 1)
  })
})

describe('searching the deck', () => {
  const rng = createRng(77)
  let s: GameState

  beforeEach(() => {
    s = createGame(rng)
    s = act(s, 'ana', { type: 'join', name: 'Ana' }, rng)
    s = act(s, 'bob', { type: 'join', name: 'Bob' }, rng)
  })

  const search = (who: string, open = true) => act(s, who, { type: 'searchDeck', open }, rng)
  const isSearching = (who: string) => !!s.players.find((p) => p.id === who)?.searchingDeck

  it('marks only the actor as searching, until they close the search', () => {
    s = search('ana')
    expect(isSearching('ana')).toBe(true)
    expect(isSearching('bob')).toBe(false)
    s = search('ana', false)
    expect(isSearching('ana')).toBe(false)
  })

  it('ends the search when the player disconnects', () => {
    s = act(search('ana'), 'ana', { type: 'leave' }, rng)
    expect(isSearching('ana')).toBe(false)
  })

  it('lets the searcher take any card from the deck into their hand', () => {
    s = search('ana')
    const cardId = s.deck[17]
    s = act(s, 'ana', { type: 'takeToHand', cardId }, rng)
    expect(s.hands.ana).toEqual([cardId])
    expect(s.deck).not.toContain(cardId)
    expect(new Set(allCardIds(s)).size).toBe(40)
    expect(allCardIds(s)).toHaveLength(40)
  })

  it('lets the searcher discard a deck card or move it to the top/bottom', () => {
    s = search('ana')
    const [, a, b, c] = s.deck
    s = act(s, 'ana', { type: 'discard', cardId: a }, rng)
    s = act(s, 'ana', { type: 'returnToDeck', cardId: b, position: 'top' }, rng)
    s = act(s, 'ana', { type: 'returnToDeck', cardId: c, position: 'bottom' }, rng)
    expect(s.discard).toEqual([a])
    expect(s.deck.at(-1)).toBe(b)
    expect(s.deck[0]).toBe(c)
    expect(s.deck).toHaveLength(39)
  })

  it.each([
    { type: 'takeToHand' },
    { type: 'discard' },
    { type: 'returnToDeck', position: 'top' },
  ] as const)('does not let anyone else $type a deck card', (action) => {
    s = search('ana')
    const result = applyAction(s, 'bob', { ...action, cardId: s.deck[5] }, rng)
    expect(result.ok).toBe(false)
  })
})

describe('dragging cards', () => {
  const rng = createRng(31)
  const at = { x: 0.3, y: 0.6 }
  let s: GameState

  beforeEach(() => {
    s = createGame(rng)
    s = act(s, 'ana', { type: 'join', name: 'Ana' }, rng)
    s = act(s, 'bob', { type: 'join', name: 'Bob' }, rng)
  })

  describe('from the discard pile to the table', () => {
    it('puts the card where it was dropped, for any player', () => {
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      const [cardId] = s.hands.ana
      s = act(s, 'ana', { type: 'discard', cardId }, rng)
      s = act(s, 'bob', { type: 'play', cardId, ...at, faceUp: true }, rng)
      expect(s.discard).toEqual([])
      expect(s.table).toEqual([{ id: cardId, ...at, faceUp: true, rotation: 0 }])
    })

    it("still cannot play a card from another player's hand or from the deck", () => {
      s = act(s, 'ana', { type: 'draw', count: 1 }, rng)
      for (const cardId of [s.hands.ana[0], s.deck[0]]) {
        const result = applyAction(s, 'bob', { type: 'play', cardId, ...at, faceUp: true }, rng)
        expect(result.ok).toBe(false)
      }
    })
  })

  describe('from the deck to the table', () => {
    it('plays the top card, face down', () => {
      const top = s.deck.at(-1)!
      s = act(s, 'ana', { type: 'playFromDeck', ...at }, rng)
      expect(s.table).toEqual([{ id: top, ...at, faceUp: false, rotation: 0 }])
      expect(s.deck).toHaveLength(39)
      expect(s.deck).not.toContain(top)
    })

    it('fails when the deck is empty', () => {
      s = act(s, 'ana', { type: 'draw', count: 40 }, rng)
      expect(applyAction(s, 'ana', { type: 'playFromDeck', ...at }, rng).ok).toBe(false)
    })
  })

  describe('within my hand', () => {
    let a: string, b: string, c: string
    beforeEach(() => {
      s = act(s, 'ana', { type: 'draw', count: 3 }, rng)
      ;[a, b, c] = s.hands.ana
    })

    it('moves a card to a new position, forwards or backwards', () => {
      expect(act(s, 'ana', { type: 'moveInHand', cardId: a, index: 2 }, rng).hands.ana).toEqual([b, c, a])
      expect(act(s, 'ana', { type: 'moveInHand', cardId: c, index: 0 }, rng).hands.ana).toEqual([c, a, b])
    })

    it('puts the card last when the position is past the end', () => {
      expect(act(s, 'ana', { type: 'moveInHand', cardId: a, index: 30 }, rng).hands.ana).toEqual([b, c, a])
    })

    it("cannot reorder another player's hand", () => {
      expect(applyAction(s, 'bob', { type: 'moveInHand', cardId: a, index: 2 }, rng).ok).toBe(false)
    })
  })
})

describe('looking at the first cards of the deck', () => {
  const rng = createRng(3)
  let s: GameState
  let a: string, b: string, c: string // in draw order

  beforeEach(() => {
    s = createGame(rng)
    s = act(s, 'ana', { type: 'join', name: 'Ana' }, rng)
    s = act(s, 'bob', { type: 'join', name: 'Bob' }, rng)
    ;[a, b, c] = s.deck.slice(-3).reverse()
    s = act(s, 'ana', { type: 'peekDeck', count: 3 }, rng)
  })

  const drawAll = (state: GameState) =>
    act(state, 'bob', { type: 'draw', count: state.deck.length }, rng).hands.bob

  it('lifts them off the deck, next one to draw first', () => {
    expect(s.peeks?.ana).toEqual([a, b, c])
    expect(s.deck).toHaveLength(37)
  })

  it('puts them back in the order I choose, on top and at the bottom', () => {
    const rest = s.deck.toReversed()
    s = act(s, 'ana', { type: 'returnPeeked', top: [c, b], bottom: [a] }, rng)
    expect(drawAll(s)).toEqual([c, b, ...rest, a])
    expect(s.peeks?.ana).toBeUndefined()
  })

  it('keeps the order of several cards at the bottom', () => {
    s = act(s, 'ana', { type: 'returnPeeked', top: [], bottom: [b, a, c] }, rng)
    expect(drawAll(s).slice(-3)).toEqual([b, a, c])
  })

  it.each([
    ['one is missing', () => ({ top: [a, b], bottom: [] })],
    ['one is repeated', () => ({ top: [a, b, c], bottom: [a] })],
    ['one replaces another', () => ({ top: [a, a, b], bottom: [] })],
    ['one is not mine to move', () => ({ top: [a, b, s.deck[0]], bottom: [] })],
  ])('rejects the arrangement when %s', (_, order) => {
    expect(applyAction(s, 'ana', { type: 'returnPeeked', ...order() }, rng).ok).toBe(false)
  })

  it('does not let another player return them, or take them', () => {
    expect(applyAction(s, 'bob', { type: 'returnPeeked', top: [a, b, c], bottom: [] }, rng).ok).toBe(false)
    s = act(s, 'bob', { type: 'searchDeck', open: true }, rng)
    expect(applyAction(s, 'bob', { type: 'takeToHand', cardId: a }, rng).ok).toBe(false)
  })

  it('is not affected by others drawing or shuffling meanwhile', () => {
    s = act(s, 'bob', { type: 'draw', count: 1 }, rng)
    s = act(s, 'bob', { type: 'shuffle' }, rng)
    s = act(s, 'ana', { type: 'returnPeeked', top: [a, b, c], bottom: [] }, rng)
    expect(s.deck).toHaveLength(39)
    expect(s.deck.slice(-3)).toEqual([c, b, a])
  })

  it('needs enough cards, and one look at a time', () => {
    expect(applyAction(s, 'bob', { type: 'peekDeck', count: 38 }, rng).ok).toBe(false)
    expect(applyAction(s, 'ana', { type: 'peekDeck', count: 1 }, rng).ok).toBe(false)
  })

  it('puts them back as they were if I leave', () => {
    s = act(s, 'ana', { type: 'leave' }, rng)
    expect(s.deck.slice(-3)).toEqual([c, b, a])
    expect(s.peeks?.ana).toBeUndefined()
  })

  it('ends when the game is reset', () => {
    s = act(s, 'bob', { type: 'reset' }, rng)
    expect(s.deck.toSorted()).toEqual(Object.keys(s.cards).toSorted())
    expect(s.peeks?.ana).toBeUndefined()
  })
})

describe('showing my hand to one player (Espía, Asaltar)', () => {
  const rng = createRng(5)
  let s: GameState
  let hand: string[]

  beforeEach(() => {
    s = createGame(rng)
    for (const id of ['ana', 'bob', 'eva']) s = act(s, id, { type: 'join', name: id }, rng)
    s = act(s, 'ana', { type: 'deal', count: 3 }, rng)
    hand = s.hands.ana
    s = act(s, 'ana', { type: 'showHand', to: 'bob', cardIds: hand }, rng)
  })

  it('leaves the cards in my hand', () => {
    expect(s.hands.ana).toEqual(hand)
    expect(s.shows).toEqual({ ana: { to: 'bob', cardIds: hand } })
  })

  it('is refused for cards I do not hold, repeated cards, myself, and absent or unknown players', () => {
    const refused = (to: string, cardIds: string[]) =>
      expect(applyAction(s, 'ana', { type: 'showHand', to, cardIds }, rng).ok).toBe(false)
    refused('bob', [s.hands.eva[0]])
    refused('bob', [s.deck[0]])
    refused('bob', [hand[0], hand[0]])
    refused('ana', hand)
    refused('nobody', hand)
    s = act(s, 'eva', { type: 'leave' }, rng)
    refused('eva', hand)
  })

  it('lets that player keep one card, and only one', () => {
    s = act(s, 'bob', { type: 'takeShown', cardId: hand[1] }, rng)
    expect(s.hands.ana).toEqual([hand[0], hand[2]])
    expect(s.hands.bob.at(-1)).toBe(hand[1])
    expect(s.shows).toEqual({})
    expect(applyAction(s, 'bob', { type: 'takeShown', cardId: hand[0] }, rng).ok).toBe(false)
    expect(allCardIds(s).toSorted()).toEqual(Object.keys(s.cards).toSorted())
  })

  it('lets nobody take a card that was not shown to them', () => {
    s = act(s, 'ana', { type: 'showHand', to: 'bob', cardIds: [hand[0]] }, rng)
    expect(applyAction(s, 'bob', { type: 'takeShown', cardId: hand[1] }, rng).ok).toBe(false)
    expect(applyAction(s, 'eva', { type: 'takeShown', cardId: hand[0] }, rng).ok).toBe(false)
  })

  it.each(['ana', 'bob'])('can be ended by %s', (who) => {
    s = act(s, who, { type: 'stopShowing', owner: 'ana' }, rng)
    expect(s.shows).toEqual({})
  })

  it('cannot be ended by anybody else', () => {
    expect(applyAction(s, 'eva', { type: 'stopShowing', owner: 'ana' }, rng).ok).toBe(false)
  })

  it('forgets a card that left my hand, even if it comes back', () => {
    s = act(s, 'ana', { type: 'discard', cardId: hand[0] }, rng)
    s = act(s, 'ana', { type: 'takeToHand', cardId: hand[0] }, rng)
    expect(s.shows?.ana.cardIds).toEqual([hand[1], hand[2]])
  })

  it('ends when no shown card is left', () => {
    for (const cardId of hand) s = act(s, 'ana', { type: 'discard', cardId }, rng)
    expect(s.shows).toEqual({})
  })

  it.each([
    ['ana', 'leave'],
    ['bob', 'leave'],
    ['ana', 'giveUpSeat'],
    ['bob', 'giveUpSeat'],
    ['eva', 'reset'],
  ] as const)('ends when %s does: %s', (who, type) => {
    s = act(s, who, { type }, rng)
    expect(s.shows).toEqual({})
  })

  it('ends if the server restarted and one of them is gone', () => {
    expect(dropMissing(s, new Set(['ana', 'eva'])).shows).toEqual({})
  })
})

describe('orbs and gems', () => {
  const rng = createRng(6)
  let s: GameState
  const tokens = (id: string) => s.players.find((p) => p.id === id)?.tokens ?? { orb: 0, gem: 0 }
  const ask = (id: string, token: 'orb' | 'gem', times = 1) => {
    for (let i = 0; i < times; i++) s = act(s, id, { type: 'askToken', token }, rng)
  }

  beforeEach(() => {
    s = createGame(rng)
    for (const id of ['ana', 'bob', 'caro', 'dani']) s = act(s, id, { type: 'join', name: id }, rng)
  })

  it('gives one to the player who asks', () => {
    ask('ana', 'orb', 2)
    ask('ana', 'gem')
    expect(tokens('ana')).toEqual({ orb: 2, gem: 1 })
    expect(tokens('bob')).toEqual({ orb: 0, gem: 0 })
  })

  it('does not form a gem by itself: the others can still answer to the third orb', () => {
    ask('ana', 'orb', 4)
    expect(tokens('ana')).toEqual({ orb: 4, gem: 0 })
  })

  it('discards one of mine, never below zero', () => {
    ask('ana', 'orb')
    s = act(s, 'ana', { type: 'discardToken', token: 'orb' }, rng)
    expect(tokens('ana')).toEqual({ orb: 0, gem: 0 })
    expect(applyAction(s, 'ana', { type: 'discardToken', token: 'orb' }, rng).ok).toBe(false)
  })

  it('forms a gem with 3 orbs, and keeps the rest', () => {
    ask('ana', 'orb', 2)
    expect(applyAction(s, 'ana', { type: 'formGem' }, rng).ok).toBe(false)
    ask('ana', 'orb', 2)
    s = act(s, 'ana', { type: 'formGem' }, rng)
    expect(tokens('ana')).toEqual({ orb: 1, gem: 1 })
  })

  it('a reset takes them all away', () => {
    ask('ana', 'orb')
    ask('bob', 'gem')
    s = act(s, 'caro', { type: 'reset' }, rng)
    expect([tokens('ana'), tokens('bob')]).toEqual([{ orb: 0, gem: 0 }, { orb: 0, gem: 0 }])
  })

  it('an absent player keeps them, and also the seat in a full room', () => {
    ask('bob', 'gem')
    s = act(s, 'bob', { type: 'leave' }, rng)
    expect(applyAction(s, 'eva', { type: 'join', name: 'Eva' }, rng).ok).toBe(false)
    s = act(s, 'bob', { type: 'join', name: 'bob' }, rng)
    expect(tokens('bob').gem).toBe(1)
  })
})

describe('red gems (the life of an object on the table)', () => {
  const rng = createRng(7)
  let s: GameState
  const put = (kind: string, faceUp = true) => {
    const cardId = Object.keys(s.cards).find((id) => s.cards[id] === kind)!
    s = act(s, 'ana', { type: 'searchDeck', open: true }, rng)
    s = act(s, 'ana', { type: 'takeToHand', cardId }, rng)
    s = act(s, 'ana', { type: 'play', cardId, x: 0.5, y: 0.5, faceUp }, rng)
    return cardId
  }
  const gems = (cardId: string) => lifeGemsOf(s.cards[cardId], s.table.find((c) => c.id === cardId)!)
  const change = (cardId: string, by: 1 | -1) => applyAction(s, 'bob', { type: 'changeLifeGems', cardId, by }, rng)
  const changed = (cardId: string, by: 1 | -1) => {
    s = act(s, 'bob', { type: 'changeLifeGems', cardId, by }, rng)
  }

  beforeEach(() => {
    s = createGame(rng)
    for (const id of ['ana', 'bob']) s = act(s, id, { type: 'join', name: id }, rng)
  })

  it('start as printed on the card', () => {
    expect(gems(put('generador'))).toBe(1)
    expect(gems(put('anulador'))).toBe(0)
  })

  it('can be added to any object, also one without them', () => {
    const [generador, anulador] = [put('generador'), put('anulador')]
    changed(generador, 1)
    changed(anulador, 1)
    expect([gems(generador), gems(anulador)]).toEqual([2, 1])
  })

  it('without the last one, the card stays: the others can still answer', () => {
    const cardId = put('generador')
    changed(cardId, -1)
    expect(gems(cardId)).toBe(0)
    expect(s.discard).toEqual([])
    expect(change(cardId, -1).ok).toBe(false)
  })

  it('are only for objects that are face up on the table', () => {
    expect(change(put('energia'), 1).ok).toBe(false)
    expect(change(put('escudo', false), 1).ok).toBe(false)
    expect(change(s.deck[0], 1).ok).toBe(false)
  })

  it('stay when the card is moved or turned, and start again when it is played again', () => {
    const cardId = put('generador')
    changed(cardId, 1)
    s = act(s, 'ana', { type: 'move', cardId, x: 0.1, y: 0.1 }, rng)
    s = act(s, 'ana', { type: 'rotate', cardId, by: 15 }, rng)
    for (let i = 0; i < 2; i++) s = act(s, 'ana', { type: 'flip', cardId }, rng)
    expect(gems(cardId)).toBe(2)
    s = act(s, 'ana', { type: 'discard', cardId }, rng)
    s = act(s, 'ana', { type: 'play', cardId, x: 0.5, y: 0.5, faceUp: true }, rng)
    expect(gems(cardId)).toBe(1)
  })

  it('say nothing about a card that is face down', () => {
    const cardId = put('generador')
    changed(cardId, 1)
    expect(viewFor(s, 'bob').table[0].lifeGems).toBe(2)
    s = act(s, 'ana', { type: 'flip', cardId }, rng)
    for (const who of ['ana', 'bob']) expect(viewFor(s, who).table[0]).not.toHaveProperty('lifeGems')
  })
})

describe('counter of a card', () => {
  const at = { x: 0.5, y: 0.5 }
  const rng = createRng(1)
  let s: GameState
  const idOf = (kind: string) => Object.keys(s.cards).find((id) => s.cards[id] === kind)!
  const put = (kind: string, faceUp = true) => {
    const cardId = idOf(kind)
    s = act(s, 'ana', { type: 'searchDeck', open: true }, rng)
    s = act(s, 'ana', { type: 'takeToHand', cardId }, rng)
    s = act(s, 'ana', { type: 'play', cardId, ...at, faceUp }, rng)
    return cardId
  }
  const change = (cardId: string, by: 1 | -1) => applyAction(s, 'bob', { type: 'changeCounter', cardId, by }, rng)
  const changed = (cardId: string, by: 1 | -1) => {
    s = act(s, 'bob', { type: 'changeCounter', cardId, by }, rng)
  }
  const counter = () => s.table[0].counter ?? 0

  beforeEach(() => {
    s = createGame(rng)
    for (const id of ['ana', 'bob']) s = act(s, id, { type: 'join', name: id }, rng)
  })

  it('goes up from zero, and down again, but not below zero', () => {
    const cardId = put('bomba')
    expect(change(cardId, -1).ok).toBe(false)
    changed(cardId, 1)
    changed(cardId, 1)
    expect(counter()).toBe(2)
    changed(cardId, -1)
    expect(counter()).toBe(1)
  })

  it('is only for cards that count something, face up on the table', () => {
    expect(change(put('generador'), 1).ok).toBe(false)
    expect(change(idOf('bomba'), 1).ok).toBe(false)
    expect(change(put('bomba', false), 1).ok).toBe(false)
  })

  it('stays when the card is moved, and starts again when it is played again', () => {
    const cardId = put('bomba')
    changed(cardId, 1)
    s = act(s, 'ana', { type: 'move', cardId, x: 0.1, y: 0.1 }, rng)
    expect(counter()).toBe(1)
    s = act(s, 'ana', { type: 'discard', cardId }, rng)
    s = act(s, 'ana', { type: 'play', cardId, ...at, faceUp: true }, rng)
    expect(counter()).toBe(0)
  })

  it('says nothing about a card that is face down', () => {
    const cardId = put('bomba')
    changed(cardId, 1)
    expect(viewFor(s, 'bob').table[0].counter).toBe(1)
    s = act(s, 'ana', { type: 'flip', cardId }, rng)
    for (const who of ['ana', 'bob']) expect(viewFor(s, who).table[0]).not.toHaveProperty('counter')
  })
})
