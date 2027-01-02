import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ErrorNotice } from './ErrorNotice'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

it('goes away by itself after a few seconds', () => {
  const onClose = vi.fn()
  render(<ErrorNotice message="No quedan cartas en el mazo" onClose={onClose} />)
  expect(screen.getByRole('alert')).toHaveTextContent('No quedan cartas en el mazo')
  pass(3000)
  expect(onClose).not.toHaveBeenCalled()
  pass(1000)
  expect(onClose).toHaveBeenCalledOnce()
})

it('can be closed before', () => {
  const onClose = vi.fn()
  render(<ErrorNotice message="No quedan cartas en el mazo" onClose={onClose} />)
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
  expect(onClose).toHaveBeenCalledOnce()
})
