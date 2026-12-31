import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ShareDialog } from './ShareDialog'

const url = 'https://myt.example/room/abc123'
afterEach(() => vi.unstubAllGlobals())

function setup({ clipboard, share }: { clipboard?: object; share?: unknown } = {}) {
  const user = userEvent.setup()
  // jsdom has neither. Replaced after userEvent.setup(), which adds a clipboard.
  vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: clipboard }, share: { value: share } }))
  render(<ShareDialog url={url} onClose={vi.fn()} />)
  const dialog = within(screen.getByRole('dialog', { name: 'Compartir' }))
  return { user, dialog, link: dialog.getByRole<HTMLInputElement>('textbox', { name: 'Link de la partida' }) }
}

describe('ShareDialog', () => {
  it('shows the link and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const { user, dialog, link } = setup({ clipboard: { writeText } })
    expect(link).toHaveValue(url)
    await user.click(dialog.getByRole('button', { name: 'Copiar link' }))
    expect(writeText).toHaveBeenCalledExactlyOnceWith(url)
    expect(dialog.getByRole('status')).toHaveTextContent('Link copiado')
  })

  it.each([
    ['there is no clipboard, as without HTTPS', undefined],
    ['the browser refuses', { writeText: vi.fn().mockRejectedValue(new Error('denied')) }],
  ])('selects the link to copy it by hand if %s', async (_, clipboard) => {
    const { user, dialog, link } = setup({ clipboard })
    await user.click(dialog.getByRole('button', { name: 'Copiar link' }))
    expect(dialog.getByRole('status')).toHaveTextContent('Copialo a mano')
    expect(link).toHaveFocus()
    expect([link.selectionStart, link.selectionEnd]).toEqual([0, url.length])
  })

  it('opens the share menu of the phone, and closing it is not an error', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('', 'AbortError'))
    const { user, dialog } = setup({ share })
    await user.click(dialog.getByRole('button', { name: 'Compartir con…' }))
    expect(share).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ url }))
    expect(dialog.getByRole('status')).toBeEmptyDOMElement()
  })

  it('does not offer it where the browser has no share menu', () => {
    expect(setup().dialog.queryByRole('button', { name: 'Compartir con…' })).toBeNull()
  })
})
