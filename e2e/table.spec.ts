import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

/** Every test starts with Ana hosting and Bob joined. */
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

test.describe('Dealing and drawing', () => {
  test('starting a game gives each player 3 cards and 2 barriers, visible to everyone as counts', async () => {
    await ana.start()
    await expect(ana.hand).toHaveCount(3)
    await expect(bob.hand).toHaveCount(3)
    await expect(bob.seat(ana)).toContainText('3 cartas')
    await expect(ana.deck).toHaveAccessibleName('Mazo (30)')
    for (const player of [ana, bob]) await expect(bob.barriersOf(player)).toHaveText('2')
  })

  for (const count of [1, 2]) {
    test(`drawing ${count} gives only me ${count} card(s)`, async () => {
      await ana.draw(count)
      await expect(ana.hand).toHaveCount(count)
      await expect(bob.hand).toHaveCount(0)
      await expect(bob.seat(ana)).toContainText(`${count} cartas`)
      await expect(bob.deck).toHaveAccessibleName(`Mazo (${40 - count})`)
    })
  }
})

test.describe('Playing cards on the table', () => {
  test.beforeEach(async () => {
    await ana.draw(1)
    await expect(ana.hand).toHaveCount(1)
  })

  test('a card played face down is hidden from everyone until flipped', async () => {
    await ana.handAction(0, 'Jugar boca abajo')
    await expect(ana.hand).toHaveCount(0)
    await expect(bob.tableCard('Carta boca abajo')).toBeVisible()

    await bob.tableAction(bob.tableCard('Carta boca abajo'), 'Voltear')
    // Once face up, both see a real card name instead of the back.
    for (const viewer of [ana, bob]) {
      await expect(viewer.tableCards).toHaveCount(1)
      await expect(viewer.tableCard('Carta boca abajo')).toHaveCount(0)
    }
  })

  test('a card played face up is visible to the other player', async () => {
    await ana.handAction(0, 'Jugar boca arriba')
    await expect(bob.tableCards).toHaveCount(1)
    await expect(bob.tableCard('Carta boca abajo')).toHaveCount(0)
  })

  test('discarding puts the card on the public discard pile', async () => {
    await ana.handAction(0, 'Descartar')
    await expect(bob.discardPile).toHaveAccessibleName('Descarte (1)')
  })
})

test('my hand survives a page reload (reconnect)', async () => {
  await ana.draw(2)
  await expect(ana.hand).toHaveCount(2)
  await ana.page.reload()
  await expect(ana.hand).toHaveCount(2)
  await expect(bob.seat(ana)).not.toHaveClass(/offline/)
})

test('on a phone, the row above the table is only as high as a card', async ({ isMobile }) => {
  test.skip(!isMobile, 'on a wide screen the piles are a column')
  await ana.page.setViewportSize({ width: 320, height: 568 }) // the narrowest phones
  const box = async (name: string) => (await ana.page.getByRole('button', { name, exact: true }).boundingBox())!
  const [orb, gem, options] = [await box('Pedir orbe'), await box('Pedir gema'), await box('Menú')]
  expect(gem.y).toBe(orb.y)
  expect(options.y).toBe(orb.y)
  expect(options.x).toBeGreaterThanOrEqual(gem.x + gem.width)
  expect(options.x + options.width).toBeLessThanOrEqual(320)
  const deck = (await ana.deck.boundingBox())!
  const table = (await ana.table.boundingBox())!
  expect(table.y - (deck.y + deck.height)).toBeLessThan(12)
})

for (const [width, height, layout] of [[1920, 950, 'column'], [1440, 800, 'column'], [1280, 720, 'row'], [1366, 650, 'row'], [1024, 768, 'row'], [800, 600, 'column']] as const) {
  test(`at ${width}x${height}, orb, gem and ☰ are together in a ${layout}, all of them in view`, async ({ isMobile }) => {
    test.skip(isMobile, 'on phones they are above the table')
    await ana.page.setViewportSize({ width, height })
    const buttons = ['Pedir orbe', 'Pedir gema', 'Menú'].map((name) => ana.page.getByRole('button', { name, exact: true }))
    for (const button of buttons) await expect(button).toBeInViewport({ ratio: 1 })
    const [orb, gem, menu] = await Promise.all(buttons.map(async (button) => (await button.boundingBox())!))
    const [along, across] = layout === 'column' ? (['y', 'x'] as const) : (['x', 'y'] as const)
    expect([gem[across], menu[across]]).toEqual([orb[across], orb[across]])
    expect(gem[along]).toBeGreaterThan(orb[along])
    expect(menu[along] - gem[along]).toBeCloseTo(gem[along] - orb[along], 0)
  })
}

test('the page of a game does not scroll', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  await ana.start()
  await expect(ana.hand).toHaveCount(3)
  // A string, because the specs are compiled without the types of the browser.
  expect(await ana.page.evaluate('document.documentElement.scrollHeight - innerHeight')).toBe(0)
  await ana.close()
})
