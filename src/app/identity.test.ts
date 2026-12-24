import { beforeEach, describe, expect, it } from 'vitest'
import { createRng } from '../shared/rng'
import { loadIdentity, saveName } from './identity'

describe('identity (who am I?) persisted in localStorage', () => {
  beforeEach(() => localStorage.clear())

  it('creates a random identity the first time and persists it', () => {
    const me = loadIdentity(localStorage, createRng(1))
    expect(me.id).toMatch(/^[\w-]+$/)
    expect(me.name).toMatch(/\w+ \w+/u)
    expect(loadIdentity(localStorage, createRng(999))).toEqual(me)
  })

  it('recovers from corrupted storage', () => {
    localStorage.setItem('myt.identity', '{broken')
    expect(loadIdentity(localStorage, createRng(1)).id).toBeTruthy()
  })

  it('saves a new name, keeping the id', () => {
    const me = loadIdentity(localStorage, createRng(1))
    expect(saveName(localStorage, 'Nico')).toEqual({ id: me.id, name: 'Nico' })
    expect(loadIdentity(localStorage, createRng(1)).name).toBe('Nico')
  })
})
