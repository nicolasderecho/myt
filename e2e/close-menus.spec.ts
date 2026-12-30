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

test('shuffling is in the menu of the deck', async () => {
  await ana.page.getByRole('button', { name: 'Opciones del mazo' }).click()
  await ana.page.getByRole('menuitem', { name: 'Barajar' }).click()
  await expect(ana.page.getByRole('menu')).toHaveCount(0)
  await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
})
