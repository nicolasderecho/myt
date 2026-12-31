import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test('two players who play a card do not put them on the same spot', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.start()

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

  // Everyone has their own area at the bottom, next to their hand.
  for (const [me, other] of [[ana, bob], [bob, ana]]) {
    const [mine, theirs] = [(await me.area(me).boundingBox())!, (await me.area(other).boundingBox())!]
    expect(mine.y).toBeGreaterThan(theirs.y)
  }
  await ana.close()
  await bob.close()
})

test('a card dropped by the player opposite lands where they drop it', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)

  // From the deck, then moved: near Bob is far from Ana.
  await bob.dragFromDeck(await bob.tablePoint(0.3, 0.3))
  await bob.drag(bob.tableCards, await bob.tablePoint(0.7, 0.8))
  await expect.poll(async () => (await ana.tablePosition(ana.tableCards)).y).toBeCloseTo(0.2, 1)
  const [bobs, anas] = [await bob.tablePosition(bob.tableCards), await ana.tablePosition(ana.tableCards)]
  expect(bobs.x).toBeCloseTo(0.7, 1)
  expect(bobs.y).toBeCloseTo(0.8, 1)
  expect(anas.x).toBeCloseTo(0.7, 1)
  await ana.close()
  await bob.close()
})
