import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

let ana: Player
let bob: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
})

test.afterEach(async () => {
  await ana.close()
  await bob.close()
})

test('Intuición: look at 3 cards and drag them into a new order, C B - rest - A', async () => {
  await ana.peek(3)
  await expect(ana.peekCards).toHaveCount(3)
  await expect(bob.seat(ana)).toContainText('mirando 3 cartas del mazo')
  await expect(bob.searchDialog).toHaveCount(0)
  await expect(bob.deck).toHaveAccessibleName('Mazo (37)')
  const [a, b, c] = await ana.peekNames()

  // Past the right edge of the rest of the deck, where there is no card yet.
  const rest = (await ana.peekRest.boundingBox())!
  await ana.drag(ana.peekCards.nth(0), { x: rest.x + rest.width + 20, y: rest.y + rest.height / 2 })
  await expect.poll(() => ana.peekRow()).toEqual([b, c, 'rest', a])

  const first = (await ana.peekCards.nth(0).boundingBox())!
  await ana.drag(ana.peekCards.nth(1), { x: first.x + first.width / 3, y: first.y + first.height / 2 })
  await expect.poll(() => ana.peekRow()).toEqual([c, b, 'rest', a])

  await ana.searchDialog.getByRole('button', { name: 'Listo' }).click()
  await expect(ana.searchDialog).toHaveCount(0)
  await expect(bob.deck).toHaveAccessibleName('Mazo (40)')
  await expect(bob.seat(ana)).not.toContainText('mirando')

  await bob.draw(2)
  await expect.poll(() => bob.handNames()).toEqual([c, b])
  await bob.search(bob.deck)
  await expect(bob.searchCards.last().getByRole('img')).toHaveAccessibleName(a!)
})

test('Escape puts the cards back as they were', async () => {
  await ana.peek(3)
  const names = await ana.peekNames()
  await ana.peekCards.nth(0).click()
  await ana.searchDialog.getByRole('button', { name: 'Abajo del mazo' }).click()
  await ana.page.keyboard.press('Escape')
  await expect(ana.searchDialog).toHaveCount(0)
  await ana.draw(3)
  await expect.poll(() => ana.handNames()).toEqual(names)
})

test('Escape while moving a card with the keyboard only drops the card', async ({ isMobile }) => {
  test.skip(isMobile, 'no keyboard on phones')
  await ana.peek(2)
  const [a, b] = await ana.peekNames()
  await ana.peekCards.nth(0).focus()
  await ana.page.keyboard.press('Space')
  await expect(ana.page.locator('[data-dnd-dragging]')).toHaveCount(1)
  await ana.page.keyboard.press('Escape')
  await expect(ana.page.locator('[data-dnd-dragging]')).toHaveCount(0)
  await expect(ana.searchDialog).toBeVisible()
  expect(await ana.peekRow()).toEqual([a, b, 'rest'])
})

test('reloading while looking gives the cards back to the deck', async () => {
  await ana.peek(3)
  await expect(bob.deck).toHaveAccessibleName('Mazo (37)')
  await ana.page.reload()
  await expect(bob.deck).toHaveAccessibleName('Mazo (40)')
  await expect(ana.table).toBeVisible()
  await expect(ana.searchDialog).toHaveCount(0)
})
