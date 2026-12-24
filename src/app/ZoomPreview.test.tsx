import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [{ id: 'ana', name: 'Ana', connected: true, handCount: 1 }],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 30,
  discard: [],
  table: [
    { id: 'c8', x: 0.2, y: 0.5, faceUp: true, rotated: false, kind: 'bomba' },
    { id: 'c9', x: 0.6, y: 0.5, faceUp: false, rotated: false },
  ],
}

const zoom = () => screen.queryByRole('img', { name: /ampliada/i })

function setup() {
  render(<GameTable view={view} send={vi.fn()} onLeave={vi.fn()} />)
  return userEvent.setup()
}

describe('Alt + hover zooms a card', () => {
  it('shows a large preview of the hovered hand card while Alt is held', async () => {
    const user = setup()
    await user.hover(screen.getByAltText('Fuego'))
    expect(zoom()).toBeNull()

    await user.keyboard('{Alt>}')
    expect(zoom()).toHaveAccessibleName('Fuego (ampliada)')
    expect(zoom()).toHaveAttribute('src', '/cards/large/fuego.webp')

    await user.keyboard('{/Alt}')
    expect(zoom()).toBeNull()
  })

  it('works the other way round: hold Alt, then hover a table card', async () => {
    const user = setup()
    await user.keyboard('{Alt>}')
    await user.hover(screen.getByRole('button', { name: 'Bomba' }))
    expect(zoom()).toHaveAccessibleName('Bomba (ampliada)')
  })

  it('follows the pointer to another card and hides when leaving cards', async () => {
    const user = setup()
    await user.keyboard('{Alt>}')
    await user.hover(screen.getByAltText('Fuego'))
    await user.hover(screen.getByRole('button', { name: 'Bomba' }))
    expect(zoom()).toHaveAccessibleName('Bomba (ampliada)')
    await user.hover(screen.getByRole('region', { name: 'Mesa' }))
    expect(zoom()).toBeNull()
  })

  it('never zooms a face-down card (nothing to reveal)', async () => {
    const user = setup()
    await user.keyboard('{Alt>}')
    await user.hover(screen.getByRole('button', { name: 'Carta boca abajo' }))
    expect(zoom()).toBeNull()
  })

  it('closes when the window loses focus (e.g. Alt+Tab swallows the keyup)', async () => {
    const user = setup()
    await user.hover(screen.getByAltText('Fuego'))
    await user.keyboard('{Alt>}')
    expect(zoom()).not.toBeNull()
    act(() => {
      fireEvent.blur(window)
    })
    expect(zoom()).toBeNull()
  })
})
