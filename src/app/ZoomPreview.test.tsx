import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [{ id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 1 }],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 30,
  discard: [],
  table: [
    { id: 'c8', x: 0.2, y: 0.5, faceUp: true, rotation: 0, kind: 'bomba' },
    { id: 'c9', x: 0.6, y: 0.5, faceUp: false, rotation: 0 },
  ],
}

const zoom = () => screen.queryByRole('img', { name: /ampliada/i })

function setup() {
  render(<GameTable view={view} send={vi.fn()} onLeave={vi.fn()} onRename={vi.fn()} />)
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

  it('zooms the back of a face-down card, revealing nothing', async () => {
    const user = setup()
    await user.keyboard('{Alt>}')
    await user.hover(screen.getByRole('button', { name: 'Carta boca abajo' }))
    expect(zoom()).toHaveAccessibleName('Carta boca abajo (ampliada)')
    expect(zoom()).toHaveAttribute('src', '/cards/large/back.webp')
  })

  describe('when the card changes under a still pointer', () => {
    const withTable = (table: PlayerView['table']) => (
      <GameTable view={{ ...view, version: 2, table }} send={vi.fn()} onLeave={vi.fn()} onRename={vi.fn()} />
    )
    const [bomba, hidden] = view.table

    it('shows the front after flipping it face up', async () => {
      const user = userEvent.setup()
      const { rerender } = render(withTable([hidden]))
      await user.hover(screen.getByRole('button', { name: 'Carta boca abajo' }))
      rerender(withTable([{ ...hidden, faceUp: true, kind: 'gema' }]))
      await user.keyboard('{Alt>}')
      expect(zoom()).toHaveAccessibleName('Gema (ampliada)')
    })

    it('stops showing the front after flipping it face down', async () => {
      const user = userEvent.setup()
      const { rerender } = render(withTable([bomba]))
      await user.hover(screen.getByRole('button', { name: 'Bomba' }))
      rerender(withTable([{ ...bomba, faceUp: false, kind: undefined }]))
      await user.keyboard('{Alt>}')
      expect(zoom()).toHaveAccessibleName('Carta boca abajo (ampliada)')
    })

    it('closes if the card leaves the table', async () => {
      const user = userEvent.setup()
      const { rerender } = render(withTable([bomba]))
      await user.hover(screen.getByRole('button', { name: 'Bomba' }))
      await user.keyboard('{Alt>}')
      rerender(withTable([]))
      expect(zoom()).toBeNull()
    })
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
