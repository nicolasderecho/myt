import { describe, expect, it } from 'vitest'
import { addMessage, isTooFast, MAX_CHAT_MESSAGES, type ChatMessage } from './chat'

const ana = { id: 'ana', name: 'Ana', seat: 0 }
const say = (chat: readonly ChatMessage[], text: string, at = 0) => addMessage(chat, ana, text, at)

describe('addMessage', () => {
  it('keeps who wrote it as they were then: they can change their name, or leave', () => {
    expect(say([], 'hola', 5_000)).toEqual([{ id: 1, player: 'ana', name: 'Ana', seat: 0, text: 'hola', at: 5_000 }])
  })

  it('keeps only the last ones, and never repeats an id', () => {
    let chat: ChatMessage[] = []
    for (let i = 1; i <= MAX_CHAT_MESSAGES + 3; i++) chat = say(chat, `n${i}`)
    expect(chat).toHaveLength(MAX_CHAT_MESSAGES)
    expect(chat[0]).toMatchObject({ id: 4, text: 'n4' })
    expect(chat.at(-1)).toMatchObject({ id: MAX_CHAT_MESSAGES + 3 })
  })
})

describe('isTooFast: each message is a written row', () => {
  it('allows some in a row, and more after a while', () => {
    const times = [1_000, 2_000, 3_000]
    expect(isTooFast(times, 4_000, 4)).toBe(false)
    expect(isTooFast(times, 4_000, 3)).toBe(true)
    expect(isTooFast(times, 11_001, 3)).toBe(false)
  })
})
