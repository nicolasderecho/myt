import { fireEvent, render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Card } from './Card'
import { GameContext } from './GameContext'

const srcs = (root: HTMLElement) => [...root.querySelectorAll('img')].map((i) => i.getAttribute('src'))

it('keeps the front on screen until the flip to face down has finished', () => {
  // Once a card is face down the server stops telling us its kind. Dropping the
  // front image right away left nothing to see during the first half of the turn.
  const { container, rerender } = render(<Card kind="fuego" faceUp />)
  rerender(<Card faceUp={false} />)
  expect(srcs(container)).toEqual(['/cards/fuego.webp', '/cards/back.webp'])

  fireEvent.transitionEnd(container.querySelector('.card-inner')!)
  expect(srcs(container)).toEqual(['/cards/back.webp'])
})

it('has the art of the game of the room', () => {
  const { container } = render(
    <GameContext value="expansion">
      <Card kind="fuego" faceUp />
    </GameContext>,
  )
  expect(srcs(container)).toEqual(['/cards/expansion/fuego.webp', '/cards/back.webp'])
})
