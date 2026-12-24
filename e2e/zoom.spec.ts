import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test.describe('Alt + hover zoom', () => {
  test.skip(({ isMobile }) => isMobile, 'phones have no Alt key or hover')

  test('holding Alt over a card shows a large preview; releasing hides it', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    await ana.draw(1)
    await expect(ana.hand).toHaveCount(1)

    await ana.hand.first().hover()
    await expect(ana.zoomPreview).toHaveCount(0)

    await ana.page.keyboard.down('Alt')
    await expect(ana.zoomPreview).toBeVisible()
    // The preview uses the high-resolution image.
    await expect(ana.zoomPreview).toHaveAttribute('src', /\/cards\/large\//)

    await ana.page.keyboard.up('Alt')
    await expect(ana.zoomPreview).toHaveCount(0)
    await ana.close()
  })

  test('a face-down card on the table cannot be zoomed', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    await ana.draw(1)
    await ana.handAction(0, 'Jugar boca abajo')

    await ana.tableCard('Carta boca abajo').hover()
    await ana.page.keyboard.down('Alt')
    await expect(ana.zoomPreview).toHaveCount(0)
    await ana.page.keyboard.up('Alt')
    await ana.close()
  })
})
