import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test.describe('holding a finger on a card', () => {
  test.skip(({ isMobile }) => !isMobile, 'needs a touch screen')

  let ana: Player
  test.beforeEach(async ({ browser }, testInfo) => {
    ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    await ana.takeFromDeck('Bomba')
  })
  test.afterEach(({ isMobile }) => (isMobile ? ana.close() : undefined)) // runs for skipped tests too
  const toolbar = () => ana.page.getByRole('toolbar')

  test('zooms it until I tap, and the tap reaches nothing else', async () => {
    const finger = await ana.touch(ana.hand)
    await expect(ana.zoomPreview).toHaveAccessibleName('Bomba (ampliada)')
    await finger.drop()
    await ana.page.waitForTimeout(300) // a late click would close it or select the card
    await expect(ana.zoomPreview).toBeVisible()
    await expect(toolbar()).toHaveCount(0)

    // All of it fits on the screen.
    const box = (await ana.zoomPreview.boundingBox())!
    const screen = ana.page.viewportSize()!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(screen.width)
    expect(box.y + box.height).toBeLessThanOrEqual(screen.height)

    const deck = (await ana.deck.boundingBox())!
    await ana.page.touchscreen.tap(deck.x + 10, deck.y + 40)
    await expect(ana.zoomPreview).toHaveCount(0)
    await expect(ana.hand).toHaveCount(1) // it didn't draw

    await ana.hand.tap()
    await expect(toolbar()).toBeVisible()
  })

  test('moving while a hand card is large goes on as a drag', async () => {
    const finger = await ana.touch(ana.hand)
    await expect(ana.zoomPreview).toBeVisible()
    await finger.moveTo(await ana.tablePoint(0.5, 0.4))
    await expect(ana.zoomPreview).toHaveCount(0)
    await finger.drop()
    await expect(ana.tableCard('Bomba')).toBeVisible()
    await expect(ana.hand).toHaveCount(0)
    expect((await ana.tablePosition(ana.tableCards)).y).toBeCloseTo(0.4, 1)
  })

  test('the same on the table', async () => {
    await ana.handAction(0, 'Jugar boca arriba')
    const finger = await ana.touch(ana.tableCards)
    await expect(ana.zoomPreview).toBeVisible()
    await finger.moveTo(await ana.tablePoint(0.7, 0.3))
    await expect(ana.zoomPreview).toHaveCount(0)
    await finger.drop()
    await expect.poll(async () => (await ana.tablePosition(ana.tableCards)).x).toBeCloseTo(0.7, 1)
  })

  test('works in the search of a pile, and "back" closes only the zoom', async () => {
    await ana.handAction(0, 'Descartar')
    await ana.discardPile.click()
    const finger = await ana.touch(ana.searchCards)
    await expect(ana.zoomPreview).toBeVisible()
    await finger.drop()
    await ana.page.keyboard.press('Escape') // the same path as Android's back button
    await expect(ana.zoomPreview).toHaveCount(0)
    await expect(ana.searchDialog).toBeVisible()
  })
})
