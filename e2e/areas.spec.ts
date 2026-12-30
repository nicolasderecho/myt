import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test('two players who play a card do not put them on the same spot', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.deal(1)

  for (const [i, player] of [ana, bob].entries()) {
    await player.handAction(0, 'Jugar boca abajo')
    await expect(ana.tableCards).toHaveCount(i + 1)
    await expect(bob.tableCards).toHaveCount(i + 1)
  }

  // Each card is inside the area of its player, on both screens.
  for (const viewer of [ana, bob]) {
    for (const [i, player] of [ana, bob].entries()) {
      const area = (await viewer.area(player).boundingBox())!
      const card = (await viewer.tableCards.nth(i).boundingBox())!
      expect(card.x).toBeGreaterThanOrEqual(area.x)
      expect(card.y).toBeGreaterThanOrEqual(area.y)
      expect(card.x + card.width).toBeLessThanOrEqual(area.x + area.width)
      expect(card.y + card.height).toBeLessThanOrEqual(area.y + area.height)
    }
  }
  await ana.close()
  await bob.close()
})
