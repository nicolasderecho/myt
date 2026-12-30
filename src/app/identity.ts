/**
 * The local player's identity: a stable random id + a display name, kept in
 * localStorage so reloading the page (or reconnecting) keeps your seat and
 * hand. No accounts — good enough for playing with friends.
 */
import { randomPlayerName } from '../shared/names'
import type { Rng } from '../shared/rng'

export interface Identity {
  id: string
  name: string
}

const KEY = 'myt.identity'

export function loadIdentity(storage: Storage, rng: Rng): Identity {
  const stored = read(storage)
  if (stored) return stored
  const fresh = { id: newId(), name: randomPlayerName(rng) }
  saveIdentity(storage, fresh)
  return fresh
}

/** Not crypto.randomUUID(): browsers only offer it over HTTPS, and a phone on my Wi-Fi uses plain http. */
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function read(storage: Storage): Identity | null {
  try {
    const value = JSON.parse(storage.getItem(KEY) ?? 'null')
    if (typeof value?.id === 'string' && typeof value?.name === 'string') return value
  } catch {
    // corrupted or unavailable storage: fall through
  }
  return null
}

export function saveIdentity(storage: Storage, identity: Identity) {
  try {
    storage.setItem(KEY, JSON.stringify(identity))
  } catch {
    // private mode / storage disabled: identity just won't persist
  }
}
