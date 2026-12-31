import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

let ana: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  await ana.dragFromDeck(await ana.tablePoint(0.5, 0.3))
})

test.afterEach(() => ana.close())

const toolbar = () => ana.page.getByRole('toolbar')

test('tapping the empty table closes the actions of a card', async ({ isMobile }) => {
  await ana.tableCards.click()
  await expect(toolbar()).toBeVisible()
  const empty = await ana.tablePoint(0.1, 0.1)
  if (isMobile) await ana.page.touchscreen.tap(empty.x, empty.y)
  else await ana.page.mouse.click(empty.x, empty.y)
  await expect(toolbar()).toHaveCount(0)
})

test('a card covered by its own actions can be deselected with ✕', async () => {
  await ana.drag(ana.tableCards, await ana.tablePoint(0.5, 0.9))
  await ana.tableCards.click()
  await toolbar().getByRole('button', { name: 'Cerrar' }).click()
  await expect(toolbar()).toHaveCount(0)
  await expect(ana.tableCards).toHaveAttribute('aria-pressed', 'false')
})

// Chromium has CloseWatcher, which also receives the back button of Android. Playwright
// can't press that one, but Escape takes the same path.
test('Escape closes only what is open, and does not leave the room', async () => {
  await ana.tableCards.click()
  await ana.page.keyboard.press('Escape')
  await expect(toolbar()).toHaveCount(0)

  await ana.page.getByRole('button', { name: 'Opciones del mazo' }).click()
  await ana.page.keyboard.press('Escape')
  await expect(ana.page.getByRole('menu')).toHaveCount(0)
  await expect(ana.table).toBeVisible()
})

test('the help fits on the screen, and Escape closes it without leaving the room', async () => {
  await ana.gameAction('Ayuda')
  const help = ana.page.getByRole('dialog', { name: 'Ayuda' })
  await expect(help.getByRole('button', { name: 'Cerrar' })).toBeInViewport({ ratio: 1 })
  await expect(help).toBeInViewport({ ratio: 1 })
  await ana.page.keyboard.press('Escape')
  await expect(help).toHaveCount(0)
  await expect(ana.page.getByRole('button', { name: 'Opciones', exact: true })).toBeFocused()
  await expect(ana.table).toBeVisible()
})

test('shuffling is in the menu of the deck', async () => {
  await ana.page.getByRole('button', { name: 'Opciones del mazo' }).click()
  await ana.page.getByRole('menuitem', { name: 'Barajar' }).click()
  await expect(ana.page.getByRole('menu')).toHaveCount(0)
  await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
})

test('on phones, returning a card to the deck is behind ⋯; elsewhere, in the bar', async ({ isMobile }) => {
  await ana.tableCards.click()
  const more = toolbar().getByRole('button', { name: 'Más acciones' })
  const direct = toolbar().getByRole('button', { name: 'Arriba del mazo' })
  if (!isMobile) {
    await expect(more).toBeHidden()
    await direct.click()
  } else {
    await expect(direct).toBeHidden()
    await more.click()
    await ana.page.touchscreen.tap(5, 5)
    await expect(ana.page.getByRole('menu')).toHaveCount(0)
    await expect(toolbar()).toBeVisible()
    await more.click()
    await ana.page.getByRole('menuitem', { name: 'Arriba del mazo' }).click()
  }
  await expect(toolbar()).toHaveCount(0)
  await expect(ana.deck).toHaveAccessibleName('Mazo (40)')
})

test('on phones the piles show just their number, or their name if empty, without going below the card', async ({ isMobile }) => {
  test.skip(!isMobile, 'there is room for both elsewhere')
  await expect(ana.deck).toHaveText('39', { useInnerText: true })
  await expect(ana.discardPile).toHaveText('Descarte', { useInnerText: true })
  for (const pile of [ana.deck, ana.discardPile]) {
    const { width, height } = (await pile.boundingBox())!
    expect(height).toBeCloseTo((width * 977) / 677, 0) // only the card
    const label = (await pile.getByText(/^(39|Descarte)$/).boundingBox())!
    expect(label.width).toBeLessThanOrEqual(width)
  }
  await ana.tableAction(ana.tableCards, 'Descartar')
  await expect(ana.discardPile).toHaveText('1', { useInnerText: true })
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (1)')
})

test('the ☰ menu stays on a low screen, as a phone held sideways, and scrolls to its last option', async () => {
  await ana.page.setViewportSize({ width: 568, height: 320 })
  await ana.page.getByRole('button', { name: 'Opciones', exact: true }).click()
  const option = (name: string) => ana.page.getByRole('menuitem', { name })
  await expect(option('Iniciar partida')).toBeInViewport({ ratio: 1 })
  await option('Salir').scrollIntoViewIfNeeded()
  await expect(option('Salir')).toBeInViewport({ ratio: 1 })
})
