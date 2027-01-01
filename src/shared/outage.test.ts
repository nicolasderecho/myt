import { describe, expect, it } from 'vitest'
import { nextReset, outageOf } from './outage'

describe('outageOf: why the server failed', () => {
  it('recognizes the daily limit of the free plan, whichever it was', () => {
    for (const what of ['rows written', 'rows read', 'duration', 'volume of requests']) {
      expect(outageOf(new Error(`Exceeded allowed ${what} in Durable Objects free tier.`))).toBe('dailyLimit')
    }
  })

  it('does not blame the limit for anything else', () => {
    for (const error of [new Error('Durable Object is overloaded.'), new Error('Network connection lost.'), 'x', null]) {
      expect(outageOf(error)).toBe('unavailable')
    }
  })
})

it('the limits start again at midnight UTC', () => {
  expect(nextReset(new Date('2027-01-01T20:15:00Z'))).toEqual(new Date('2027-01-02T00:00:00Z'))
  expect(nextReset(new Date('2027-01-02T00:00:00Z'))).toEqual(new Date('2027-01-03T00:00:00Z'))
  expect(nextReset(new Date('2027-12-31T23:59:59Z'))).toEqual(new Date('2028-01-01T00:00:00Z'))
})
