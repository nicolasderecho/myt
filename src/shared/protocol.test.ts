import { describe, expect, it } from 'vitest'
import { MAX_CHAT_LENGTH } from './chat'
import { MAX_COUNT, MAX_ROOM_NAME_LENGTH, newRoomSchema, parseClientMessage } from './protocol'

describe('newRoomSchema', () => {
  const parse = (over: object) => newRoomSchema.safeParse({ hostName: 'Ana', ...over })

  it('needs only the name of the host, as sent by older pages', () => {
    expect(parse({}).data).toEqual({ hostName: 'Ana', game: 'base', isPrivate: false })
  })

  it('trims the name of the room', () => {
    expect(parse({ roomName: ' Viernes ', isPrivate: true }).data).toEqual({
      hostName: 'Ana',
      roomName: 'Viernes',
      game: 'base',
      isPrivate: true,
    })
  })

  it('accepts the expansion', () => {
    expect(parse({ game: 'expansion' }).data).toMatchObject({ game: 'expansion' })
  })

  it.each([
    { hostName: ' ' },
    { roomName: ' ' },
    { roomName: 'x'.repeat(MAX_ROOM_NAME_LENGTH + 1) },
    { isPrivate: 'yes' },
    { game: 'chess' },
  ])('refuses %o', (over) => {
    expect(parse(over).success).toBe(false)
  })
})

describe('parseClientMessage — validates untrusted input from the network', () => {
  it('accepts a valid action message', () => {
    const raw = JSON.stringify({ type: 'action', action: { type: 'draw', count: 2 } })
    expect(parseClientMessage(raw)).toEqual({
      ok: true,
      message: { type: 'action', action: { type: 'draw', count: 2 } },
    })
  })

  it('accepts recycleDiscard', () => {
    const raw = JSON.stringify({ type: 'action', action: { type: 'recycleDiscard' } })
    expect(parseClientMessage(raw)).toMatchObject({ ok: true })
  })

  it('accepts undo', () => {
    const raw = JSON.stringify({ type: 'action', action: { type: 'undo' } })
    expect(parseClientMessage(raw)).toMatchObject({ ok: true })
  })

  it('accepts a chat message, without the spaces around it', () => {
    const chat = (text: unknown) => parseClientMessage(JSON.stringify({ type: 'chat', text }))
    expect(chat(' hola ')).toEqual({ ok: true, message: { type: 'chat', text: 'hola' } })
    expect(chat('a'.repeat(MAX_CHAT_LENGTH)).ok).toBe(true)
    for (const bad of ['', '   ', 'a'.repeat(MAX_CHAT_LENGTH + 1), 5]) expect(chat(bad).ok).toBe(false)
  })

  it('rejects malformed JSON', () => {
    expect(parseClientMessage('{nope').ok).toBe(false)
  })

  it('rejects unknown action types', () => {
    const raw = JSON.stringify({ type: 'action', action: { type: 'cheat' } })
    expect(parseClientMessage(raw).ok).toBe(false)
  })

  it('does not let clients send server-only actions like join/leave', () => {
    const raw = JSON.stringify({ type: 'action', action: { type: 'join', name: 'x' } })
    expect(parseClientMessage(raw).ok).toBe(false)
  })

  it('rejects table coordinates outside the 0..1 range', () => {
    const raw = JSON.stringify({
      type: 'action',
      action: { type: 'move', cardId: 'c1', x: 2, y: 0 },
    })
    expect(parseClientMessage(raw).ok).toBe(false)
  })

  it('rejects silly counts', () => {
    const raw = JSON.stringify({ type: 'action', action: { type: 'draw', count: 0 } })
    expect(parseClientMessage(raw).ok).toBe(false)
  })

  it('trims and limits player names on rename', () => {
    const ok = parseClientMessage(
      JSON.stringify({ type: 'action', action: { type: 'rename', name: '  Ana  ' } }),
    )
    expect(ok).toMatchObject({ ok: true, message: { action: { name: 'Ana' } } })
    const tooLong = JSON.stringify({ type: 'action', action: { type: 'rename', name: 'x'.repeat(40) } })
    expect(parseClientMessage(tooLong).ok).toBe(false)
  })

  it('accepts searchDeck only with an explicit open flag', () => {
    const msg = (action: object) => JSON.stringify({ type: 'action', action })
    expect(parseClientMessage(msg({ type: 'searchDeck', open: true })).ok).toBe(true)
    expect(parseClientMessage(msg({ type: 'searchDeck' })).ok).toBe(false)
  })

  it.each([
    [{ type: 'playFromDeck', x: 0.5, y: 0.5 }, true],
    [{ type: 'playFromDeck', x: 1.5, y: 0.5 }, false],
    [{ type: 'moveInHand', cardId: 'c1', index: 0 }, true],
    [{ type: 'showHand', to: 'bob', cardIds: ['c1'] }, true],
    [{ type: 'showHand', to: 'bob', cardIds: [] }, false],
    [{ type: 'showHand', cardIds: ['c1'] }, false],
    [{ type: 'takeShown', cardId: 'c1' }, true],
    [{ type: 'stopShowing', owner: 'ana' }, true],
    [{ type: 'stopShowing' }, false],
    [{ type: 'askToken', token: 'orb' }, true],
    [{ type: 'askToken', token: 'beer' }, false],
    [{ type: 'discardToken', token: 'gem' }, true],
    [{ type: 'discardToken' }, false],
    [{ type: 'formGem' }, true],
    [{ type: 'swapTokens', with: 'bob' }, true],
    [{ type: 'swapTokens' }, false],
    [{ type: 'use', cardId: 'c1' }, true],
    [{ type: 'use' }, false],
    [{ type: 'changeLifeGems', cardId: 'c1', by: -1 }, true],
    [{ type: 'changeLifeGems', cardId: 'c1', by: 5 }, false],
    [{ type: 'changeCounter', cardId: 'c1', by: 1 }, true],
    [{ type: 'changeCounter', cardId: 'c1', by: 5 }, false],
    [{ type: 'markRing', ring: 'fuego', used: true }, true],
    [{ type: 'markRing', ring: 'fuego' }, false],
    [{ type: 'swapRing', ring: 'fuego' }, true],
    [{ type: 'copyRing', ring: 'fuego' }, true],
    [{ type: 'copyRing', ring: null }, true],
    [{ type: 'copyRing' }, false],
    [{ type: 'discardRing', ring: 'bomba' }, false],
    [{ type: 'takeRing' }, true],
    [{ type: 'changeRingCounter', ring: 'posibilidades', by: 1 }, true],
    [{ type: 'changeRingCounter', ring: 'posibilidades', by: 2 }, false],
    [{ type: 'peekDeck', count: 3 }, true],
    [{ type: 'peekDeck', count: 0 }, false],
    [{ type: 'returnPeeked', top: ['c1'], bottom: [] }, true],
    [{ type: 'returnPeeked', top: ['c1'] }, false],
    [{ type: 'returnPeeked', top: Array(MAX_COUNT + 1).fill('c1'), bottom: [] }, false],
    [{ type: 'moveInHand', cardId: 'c1', index: -1 }, false],
    [{ type: 'moveInHand', cardId: 'c1', index: 0.5 }, false],
    [{ type: 'rotate', cardId: 'c1', by: -15 }, true],
    [{ type: 'rotate', cardId: 'c1', by: 90 }, true],
    [{ type: 'rotate', cardId: 'c1', by: 7 }, false], // could never be straightened again
    [{ type: 'rotate', cardId: 'c1', by: 36000 }, false],
    [{ type: 'rotate', cardId: 'c1' }, false],
  ])('validates table and hand actions: %j → %s', (action, ok) => {
    expect(parseClientMessage(JSON.stringify({ type: 'action', action })).ok).toBe(ok)
  })
})
