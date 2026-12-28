import { expect, test, type Locator } from '@playwright/test'
import { Player } from './support/player.ts'

let ana: Player
let bob: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.draw(1)
  await ana.handAction(0, 'Jugar boca abajo')
  await expect(bob.tableCards).toHaveCount(1)
})

test.afterEach(async () => {
  await ana.close()
  await bob.close()
})

/** The angle on screen, in degrees (-180..180). It is on the card's picture, not on its button. */
const angleOf = (card: Locator) =>
  card.getByRole('img').evaluate((img) => {
    // e2e/ is type-checked without the browser's types.
    const { DOMMatrix, getComputedStyle } = globalThis as any
    const { a, b } = new DOMMatrix(getComputedStyle(img.closest('.card')).transform)
    return Math.round((Math.atan2(b, a) * 180) / Math.PI)
  })

async function expectAngle(degrees: number) {
  for (const player of [ana, bob]) {
    await expect.poll(() => angleOf(player.tableCards)).toBe(degrees)
  }
}

test('the buttons turn a card for everyone, and it is straight again after leaving the table', async () => {
  await ana.tableCards.click()
  const toolbar = ana.page.getByRole('toolbar')
  await toolbar.getByRole('button', { name: 'Girar a la izquierda' }).click()
  await expectAngle(-15)
  await toolbar.getByRole('button', { name: 'Girar a la derecha' }).click()
  await toolbar.getByRole('button', { name: 'Girar a la derecha' }).click()
  await expectAngle(15)
  await toolbar.getByRole('button', { name: 'Girar', exact: true }).click()
  await expectAngle(90)

  await toolbar.getByRole('button', { name: 'A mi mano' }).click()
  await expect(ana.hand).toHaveCount(1)
  await ana.handAction(0, 'Jugar boca abajo')
  await expect(bob.tableCards).toHaveCount(1)
  await expectAngle(0)
})

test('E and R turn the card under the pointer, which keeps its angle when moved', async ({ isMobile }) => {
  test.skip(isMobile, 'no keyboard or hover on phones')
  await ana.tableCards.hover()
  await ana.page.keyboard.press('r')
  await ana.page.keyboard.press('r')
  await ana.page.keyboard.press('r')
  await ana.page.keyboard.press('e')
  await expectAngle(30)

  await ana.drag(ana.tableCards, await ana.tablePoint(0.7, 0.3))
  await expect.poll(async () => (await bob.tablePosition(bob.tableCards)).x).toBeCloseTo(0.7, 1)
  await expectAngle(30)
})

test('holding R keeps turning the card until it is released', async ({ isMobile }) => {
  test.skip(isMobile, 'no keyboard or hover on phones')
  await ana.tableCards.hover()
  // Playwright doesn't repeat by itself: each extra `down` is one repeated keydown.
  await ana.page.keyboard.down('r')
  for (let i = 0; i < 3; i++) {
    await ana.page.waitForTimeout(150) // longer than the limit between steps
    await ana.page.keyboard.down('r')
  }
  await ana.page.keyboard.up('r')
  await expectAngle(60)
})
