import { describe, expect, it } from 'vitest'
import { parseRoute, roomPath } from './router'

describe('parseRoute', () => {
  it.each([
    ['/', { page: 'lobby' }],
    ['/room/abc123', { page: 'room', roomId: 'abc123' }],
    ['/room/abc123/', { page: 'room', roomId: 'abc123' }],
    ['/whatever', { page: 'lobby' }],
  ])('%s', (path, expected) => {
    expect(parseRoute(path)).toEqual(expected)
  })

  it('round-trips with roomPath', () => {
    expect(parseRoute(roomPath('x1'))).toEqual({ page: 'room', roomId: 'x1' })
  })
})
