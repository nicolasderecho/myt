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
  test('dealing 3 gives each player 3 cards, visible to everyone as counts', async () => {
    await ana.deal(3)
    await expect(ana.hand).toHaveCount(3)
    await expect(bob.hand).toHaveCount(3)
    await expect(bob.seat(ana)).toContainText('3 cartas')
    await expect(ana.deck).toHaveAccessibleName('Mazo (34)')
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

  test('clicking the deck draws one card', async () => {
    await bob.deck.click()
    await expect(bob.hand).toHaveCount(1)
  })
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

  test('dragging a table card moves it for the other player too', async ({ isMobile }) => {
    test.skip(isMobile, 'uses mouse events; touch-drag coverage is still a TODO')
    await ana.handAction(0, 'Jugar boca abajo')
    const card = ana.tableCard('Carta boca abajo')
    const before = await bob.tableCard('Carta boca abajo').boundingBox()
    const table = await ana.table.boundingBox()
    const box = await card.boundingBox()
    if (!before || !table || !box) throw new Error('elements not laid out')

    // Drag to the top-left area of the table.
    await ana.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await ana.page.mouse.down()
    await ana.page.mouse.move(table.x + table.width * 0.15, table.y + table.height * 0.2, { steps: 10 })
    await ana.page.mouse.up()

    await expect
      .poll(async () => (await bob.tableCard('Carta boca abajo').boundingBox())?.x)
      .toBeLessThan(before.x - 20)
  })
})

test('my hand survives a page reload (reconnect)', async () => {
  await ana.deal(2)
  await expect(ana.hand).toHaveCount(2)
  await ana.page.reload()
  await expect(ana.hand).toHaveCount(2)
  await expect(bob.seat(ana)).not.toHaveClass(/offline/)
})
