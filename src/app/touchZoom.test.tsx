import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [{ id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 1 }],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 30,
  discard: [{ id: 'c7', kind: 'libros' }],
  table: [
    { id: 'c8', x: 0.2, y: 0.5, faceUp: true, rotation: 0, kind: 'bomba' },
    { id: 'c9', x: 0.6, y: 0.5, faceUp: false, rotation: 0 },
  ],
}

const zoom = () => screen.queryByRole('img', { name: /ampliada/i })
const card = (name: string) => screen.getByRole('button', { name })
const finger = { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 100, clientY: 100, bubbles: true }
const press = (element: Element, over = {}) => fireEvent.pointerDown(element, { ...finger, ...over })
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

/**
 * Keeps the presses away from dnd-kit: jsdom lacks most of what a drag needs. The zoom listens
 * on the window, before this. Zoom and drag together are tested in e2e/touch-zoom.spec.ts.
 */
const noDrag = (e: Event) => e.stopPropagation()

describe('holding a finger still on a card zooms it', () => {
  beforeEach(() => {
    document.addEventListener('pointerdown', noDrag, true)
    vi.useFakeTimers()
    render(<GameTable view={view} send={vi.fn()} onLeave={vi.fn()} onRename={vi.fn()} />)
  })
  afterEach(() => {
    vi.useRealTimers()
    document.removeEventListener('pointerdown', noDrag, true)
  })

  it.each(['Fuego', 'Bomba'])('after half a second, not before (%s)', (name) => {
    press(card(name))
    wait(499)
    expect(zoom()).toBeNull()
    wait(1)
    expect(zoom()).toHaveAccessibleName(`${name} (ampliada)`)
  })

  it('stays open when I lift the finger, without selecting the card, until I tap', () => {
    press(card('Bomba'))
    wait(500)
    fireEvent.pointerUp(card('Bomba'), finger)
    fireEvent.click(card('Bomba')) // some browsers send it after a long press
    expect(zoom()).not.toBeNull()
    expect(screen.queryByRole('toolbar')).toBeNull()

    press(zoom()!)
    fireEvent.pointerUp(zoom()!, finger)
    fireEvent.click(zoom()!)
    expect(zoom()).toBeNull()
    fireEvent.click(card('Bomba')) // the next tap works as always
    expect(screen.getByRole('toolbar')).toBeInTheDocument()
  })

  it('tapping to close keeps the selected card selected', () => {
    fireEvent.click(card('Fuego'))
    press(card('Bomba'))
    wait(500)
    fireEvent.pointerUp(card('Bomba'), finger)
    press(zoom()!)
    fireEvent.click(zoom()!)
    expect(screen.getByRole('toolbar', { name: 'Acciones: Fuego' })).toBeInTheDocument()
  })

  it('closes with "back"', () => {
    press(card('Fuego'))
    wait(500)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(zoom()).toBeNull()
  })

  it('moving before that is a drag or a scroll: no zoom', () => {
    press(card('Fuego'))
    fireEvent.pointerMove(card('Fuego'), { ...finger, clientX: 107 })
    wait(1000)
    expect(zoom()).toBeNull()
  })

  it('moving afterwards closes it, but a finger that trembles does not', () => {
    press(card('Fuego'))
    wait(500)
    fireEvent.pointerMove(card('Fuego'), { ...finger, clientX: 103 })
    expect(zoom()).not.toBeNull()
    fireEvent.pointerMove(card('Fuego'), { ...finger, clientX: 107 })
    expect(zoom()).toBeNull()
  })

  it('a short tap, or a browser scroll, does not zoom', () => {
    for (const end of [fireEvent.pointerUp, fireEvent.pointerCancel]) {
      press(card('Fuego'))
      wait(200)
      end(card('Fuego'), finger)
      wait(1000)
      expect(zoom()).toBeNull()
    }
  })

  it('does nothing on a face-down card, on the piles, or with a mouse', () => {
    press(card('Carta boca abajo'))
    wait(1000)
    press(screen.getByRole('button', { name: /^descarte/i }))
    wait(1000)
    press(card('Fuego'), { pointerType: 'mouse' })
    wait(1000)
    expect(zoom()).toBeNull()
  })
})
