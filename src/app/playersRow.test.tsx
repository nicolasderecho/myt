import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayerView } from '../shared/view'
import { GameTable } from './GameTable'

const view: PlayerView = {
  me: 'ana',
  version: 1,
  players: [
    { id: 'ana', name: 'Ana', seat: 0, connected: true, handCount: 1 },
    { id: 'bob', name: 'Bob', seat: 1, connected: true, handCount: 5 },
  ],
  hand: [{ id: 'c1', kind: 'fuego' }],
  deckCount: 30,
  discard: [],
  table: [],
}

function setup(over: Partial<PlayerView> = {}) {
  const onLeave = vi.fn()
  const { unmount } = render(
    <GameTable view={{ ...view, ...over }} send={vi.fn()} onLeave={onLeave} onRename={vi.fn()} />,
  )
  const user = userEvent.setup()
  const openMenu = () => user.click(screen.getByRole('button', { name: 'Menú' }))
  const openOptions = async () => {
    await openMenu()
    await user.click(screen.getByRole('menuitem', { name: 'Opciones' }))
  }
  return { onLeave, user, openMenu, openOptions, unmount }
}
// jsdom's roles also count the <header> of a dialog.
const row = () => screen.queryAllByRole('banner').find((el) => !el.closest('dialog')) ?? null
const option = () => screen.getByRole('checkbox', { name: 'Mostrar jugadores' })
const phone = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }))

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the row of players', () => {
  it.each([
    ['a phone', true],
    ['a wide screen', false],
  ])('on %s, starts hidden: %s', async (_, isPhone) => {
    phone(isPhone)
    const { openOptions } = setup()
    expect(row() === null).toBe(isPhone)
    await openOptions()
    expect((option() as HTMLInputElement).checked).toBe(!isPhone)
  })

  it.each([true, false])('"Mostrar jugadores" switches it, and is remembered (phone: %s)', async (isPhone) => {
    phone(isPhone)
    const { user, openOptions, unmount } = setup()
    await openOptions()
    await user.click(option())
    expect(row() !== null).toBe(isPhone) // at once, behind the dialog
    expect(screen.getByRole('dialog', { name: 'Opciones' })).toBeInTheDocument()

    unmount()
    setup()
    expect(row() !== null).toBe(isPhone)
  })
})

describe('the background of the table', () => {
  const table = () => screen.getByRole('region', { name: 'Mesa' })
  const choice = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })

  it('is green until I choose another one, which is used at once and remembered', async () => {
    const { user, openOptions, unmount } = setup()
    expect(table()).toHaveAttribute('data-background', 'green')
    await openOptions()
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([
      'Verde',
      'Madera oscura',
      'Madera marrón',
      'Madera clara',
    ])
    expect(choice('Verde').checked).toBe(true)
    await user.click(choice('Madera oscura'))
    expect(table()).toHaveAttribute('data-background', 'dark-wood')

    unmount()
    setup()
    expect(table()).toHaveAttribute('data-background', 'dark-wood')
  })

  it('is green if the one it remembers does not exist any more', () => {
    localStorage.setItem('myt.background', 'marble')
    setup()
    expect(table()).toHaveAttribute('data-background', 'green')
  })
})

it('"Editar nombre" in the ☰ menu, with the row hidden', async () => {
  phone(true)
  const { user, openMenu } = setup()
  expect(row()).toBeNull()
  await openMenu()
  await user.click(screen.getByRole('menuitem', { name: 'Editar nombre' }))
  expect(screen.getByRole('textbox', { name: 'Tu nombre' })).toHaveValue('Ana')
})

it('"Salir" in the ☰ menu asks first, like the button', async () => {
  const { onLeave, user, openMenu } = setup()
  await openMenu()
  await user.click(screen.getByRole('menuitem', { name: 'Salir' }))
  expect(screen.getByRole('alertdialog', { name: '¿Salir de la partida?' })).toBeInTheDocument()
  expect(onLeave).not.toHaveBeenCalled()
})

describe('the corners say the same as the row', () => {
  beforeEach(() => phone(true))
  const [ana, bob] = view.players

  it('how many cards everybody holds', () => {
    setup()
    expect(screen.getByRole('img', { name: 'Mis cartas en la mano: 1' })).toHaveTextContent('1')
    expect(screen.getByRole('img', { name: 'Cartas en la mano de Bob: 5' })).toHaveTextContent('5')
  })

  it('how many barriers they have left, and who only needs the beer', () => {
    setup({ players: [{ ...ana, barrierCount: 2 }, { ...bob, barrierCount: 0 }] })
    const mine = screen.getByRole('img', { name: 'Mis barreras: 2' })
    expect(mine).toHaveTextContent('2')
    expect(mine.querySelector('img')).toHaveAttribute('src', '/tokens/lock.svg')
    const theirs = screen.getByRole('img', { name: 'Barreras de Bob: ninguna, va por la cerveza' })
    expect(theirs).toHaveTextContent('')
    expect(theirs.querySelector('img')).toHaveAttribute('src', '/tokens/beer.svg')
  })

  it('no barriers before the game starts', () => {
    setup()
    expect(screen.queryByRole('img', { name: /barreras/i })).toBeNull()
  })

  it.each<[string, PlayerView['players']]>([
    ['(buscando en el mazo)', [ana, { ...bob, searchingDeck: true }]],
    ['(mirando 3 cartas del mazo)', [ana, { ...bob, peekCount: 3 }]],
    ['(mirando 1 carta de Ana)', [{ ...ana, showing: { to: 'bob', count: 1 } }, bob]],
  ])('who is looking at cards: Bob %s', (text, players) => {
    setup({ players })
    expect(within(screen.getByText('Bob').closest<HTMLElement>('.corner-label')!).getByText(text)).toBeInTheDocument()
  })

  it('and nothing else when nobody is', () => {
    setup()
    expect(screen.queryByText(/^\(.*(buscando|mirando)/)).toBeNull()
  })
})
