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

// Phones, and windows at both sides of each limit in index.css.
for (const [width, height, layout] of [
  [320, 568, 'row'], [360, 640, 'row'], [412, 839, 'row'],
  [641, 600, 'grid'], [800, 600, 'grid'], [900, 830, 'grid'], [1440, 785, 'grid'], [1440, 855, 'grid'],
  [900, 865, 'column'], [1440, 865, 'column'], [1920, 950, 'column'],
  [1000, 600, 'row'], [1024, 768, 'row'], [1280, 720, 'row'], [1366, 650, 'row'],
  [1366, 705, 'row'], [1366, 715, 'row'], [1920, 715, 'row'], [1920, 775, 'row'],
] as const) {
  test(`at ${width}x${height}, orb, gem, undo and ☰ are in a ${layout}, in that order and in view`, async ({ isMobile }) => {
    test.skip(isMobile, 'the size is what matters, and it is set by hand')
    await ana.page.setViewportSize({ width, height })
    const buttons = ['Pedir orbe', 'Pedir gema', 'Deshacer', 'Menú'].map((name) => ana.page.getByRole('button', { name, exact: true }))
    for (const button of buttons) await expect(button).toBeInViewport({ ratio: 1 })
    const boxes = await Promise.all(buttons.map(async (button) => (await button.boundingBox())!))
    // For a finger, or for the mouse.
    for (const box of boxes) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(width <= 640 ? 34 : 28)
    for (const [i, next] of boxes.slice(1).entries()) {
      const box = boxes[i]
      const startsLine = layout === 'column' || (layout === 'grid' && i === 1)
      if (startsLine) expect(next.y).toBeGreaterThanOrEqual(box.y + box.height)
      else {
        expect(next.y).toBe(box.y)
        expect(next.x).toBeGreaterThanOrEqual(box.x + box.width)
      }
    }
    expect(await ana.page.evaluate('document.documentElement.scrollWidth')).toBe(width)

    // The chat is below them all.
    const chat = ana.page.getByRole('button', { name: 'Chat' })
    await expect(chat).toBeInViewport({ ratio: 1 })
    const chatBox = (await chat.boundingBox())!
    expect(chatBox.height).toBeGreaterThanOrEqual(26)
    expect(chatBox.y).toBeGreaterThanOrEqual(Math.max(...boxes.map((b) => b.y + b.height)))
    // Nothing of the column is cut off.
    expect(await ana.page.evaluate("(p => p.scrollHeight - p.clientHeight)(document.querySelector('.piles'))")).toBeLessThanOrEqual(0)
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
