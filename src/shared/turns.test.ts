import { beforeEach, describe, expect, it } from 'vitest'
import { applyAction, createGame, type Action, type GameState } from './game'
import { predict } from './predict'
import { createRng } from './rng'
import { viewFor } from './view'

const rng = createRng(13)
let s: GameState
const attempt = (actor: string, action: Action) => applyAction(s, actor, action, rng)
const act = (actor: string, action: Action) => {
  const r = attempt(actor, action)
  if (!r.ok) throw new Error(r.error)
  s = r.state
}
const current = () => viewFor(s, 'ana').turn?.player
/** Passes n times, and says who had the turn each time. */
const passes = (n: number) =>
  Array.from({ length: n }, () => {
    const player = current()!
    act(player, { type: 'pass', player })
    return player
  })
const sit = (...ids: string[]) => ids.forEach((id) => act(id, { type: 'join', name: id }))

// On the screen of ana, clockwise from her: ana, bob (above), leo (diagonal), eva (beside).
beforeEach(() => {
  s = createGame(rng)
  sit('ana', 'bob', 'eva', 'leo')
})

describe('turns', () => {
  it('nobody has one before the game starts', () => {
    expect(viewFor(s, 'ana')).not.toHaveProperty('turn')
    expect(attempt('ana', { type: 'pass', player: 'ana' }).ok).toBe(false)
  })

  it.each([
    [true, ['bob', 'leo', 'eva', 'ana', 'bob']],
    [false, ['bob', 'ana', 'eva', 'leo', 'bob']],
  ])('go around the table from who starts (clockwise: %s)', (clockwise, order) => {
    act('ana', { type: 'start', first: 'bob', clockwise })
    expect(passes(5)).toEqual(order)
  })

  it('without a chosen player, anyone here can be the first', () => {
    act('leo', { type: 'leave' })
    const firsts = new Set<string>()
    for (let i = 0; i < 40; i++) {
      act('ana', { type: 'start' })
      firsts.add(current()!)
    }
    expect([...firsts].toSorted()).toEqual(['ana', 'bob', 'eva'])
  })

  it('cannot start with somebody who is away', () => {
    act('bob', { type: 'leave' })
    expect(attempt('ana', { type: 'start', first: 'bob' }).ok).toBe(false)
  })

  it('skip empty seats and who is away', () => {
    act('eva', { type: 'giveUpSeat' })
    act('ana', { type: 'start', first: 'ana' })
    expect(passes(4)).toEqual(['ana', 'bob', 'leo', 'ana'])
    act('leo', { type: 'leave' })
    expect(passes(3)).toEqual(['bob', 'ana', 'bob'])
  })

  it('only who has it can pass, unless they are away', () => {
    act('ana', { type: 'start', first: 'ana' })
    expect(attempt('bob', { type: 'pass', player: 'ana' }).ok).toBe(false)
    act('ana', { type: 'leave' })
    act('bob', { type: 'pass', player: 'ana' })
    expect(viewFor(s, 'bob').turn?.player).toBe('bob')
  })

  it('two players who pass for an absent one at the same time do not skip the next', () => {
    act('ana', { type: 'start', first: 'ana' })
    act('ana', { type: 'leave' })
    act('eva', { type: 'pass', player: 'ana' })
    expect(attempt('leo', { type: 'pass', player: 'ana' }).ok).toBe(false)
  })

  it('go on when who has it leaves for good, or is removed', () => {
    act('ana', { type: 'start', first: 'ana' })
    act('ana', { type: 'giveUpSeat' })
    expect(viewFor(s, 'bob').turn?.player).toBe('bob')
    act('bob', { type: 'leave' })
    act('eva', { type: 'removePlayer', playerId: 'bob' })
    expect(viewFor(s, 'eva').turn?.player).toBe('leo')
  })

  it('can be assigned at any moment by anyone, without touching the cards', () => {
    act('ana', { type: 'draw', count: 2 })
    const { turn: _, ...before } = s
    act('eva', { type: 'setTurn', player: 'bob', clockwise: false }) // a game started by hand
    const { turn, ...after } = s
    expect(turn).toEqual({ player: 'bob', clockwise: false })
    expect({ ...after, version: 0 }).toEqual({ ...before, version: 0 })
    expect(passes(2)).toEqual(['bob', 'ana'])
    act('ana', { type: 'setTurn', player: 'ana', clockwise: true }) // back, and the other way
    expect(passes(2)).toEqual(['ana', 'bob'])
  })

  it('assigned at random, go to anyone here', () => {
    act('leo', { type: 'leave' })
    const players = new Set<string>()
    for (let i = 0; i < 40; i++) {
      act('ana', { type: 'setTurn', clockwise: true })
      players.add(current()!)
    }
    expect([...players].toSorted()).toEqual(['ana', 'bob', 'eva'])
  })

  it('cannot be assigned to somebody who is away, nor when the game is over', () => {
    act('bob', { type: 'leave' })
    expect(attempt('ana', { type: 'setTurn', player: 'bob', clockwise: true }).ok).toBe(false)
    s = { ...s, winner: { id: 'eva', name: 'eva' } }
    expect(attempt('ana', { type: 'setTurn', player: 'ana', clockwise: true }).ok).toBe(false)
  })

  it('end with the last player, with a reset and when somebody wins', () => {
    act('ana', { type: 'start', first: 'ana' })
    for (const id of ['bob', 'eva', 'leo']) act(id, { type: 'giveUpSeat' })
    expect(passes(2)).toEqual(['ana', 'ana']) // alone
    for (let i = 0; i < 9; i++) act('ana', { type: 'askToken', token: 'gem' })
    for (const type of ['breakBarrier', 'breakBarrier', 'drinkBeer'] as const) act('ana', { type })
    expect(current()).toBeUndefined()

    act('ana', { type: 'start' })
    act('ana', { type: 'reset' })
    expect(current()).toBeUndefined()

    act('ana', { type: 'start' })
    act('ana', { type: 'giveUpSeat' })
    expect(s.turn).toBeUndefined()
  })

  it('passing is predicted, so a double click does not pass twice', () => {
    act('ana', { type: 'start', first: 'ana' })
    const guess = predict(viewFor(s, 'ana'), { type: 'pass', player: 'ana' })
    expect(guess.turn?.player).toBe('bob')
    expect(predict(guess, { type: 'pass', player: 'ana' })).toBe(guess)
    act('ana', { type: 'pass', player: 'ana' })
    expect({ ...guess, version: s.version }).toEqual(viewFor(s, 'ana'))
  })
})
