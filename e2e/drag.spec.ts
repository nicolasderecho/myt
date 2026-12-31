import { expect, test, type Locator } from '@playwright/test'
import { Player, centerOf, type Point } from './support/player.ts'

/**
 * Real gestures: mouse on the desktop project, touch on the mobile one.
 * What each drop *means* is unit-tested in src/app/dnd.test.ts.
 */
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

/**
 * Within 2% of the table, for whoever is looking. `at` is as Ana sees it: Bob sits
 * opposite, so he sees the table turned half way.
 */
async function expectAt(viewer: Player, card: Locator, at: Point) {
  const { x, y } = viewer === bob ? { x: 1 - at.x, y: 1 - at.y } : at
  await expect(card).toHaveCount(1)
  await viewer.expectCardsConfirmed()
  await expect.poll(async () => Math.abs((await viewer.tablePosition(card)).x - x)).toBeLessThan(0.02)
  await expect.poll(async () => Math.abs((await viewer.tablePosition(card)).y - y)).toBeLessThan(0.02)
}

const spot = { x: 0.3, y: 0.4 }

test('deck → table: lands face down where I drop it, without also drawing', async () => {
  await ana.drag(ana.deck, await ana.tablePoint(spot.x, spot.y))
  for (const viewer of [ana, bob]) {
    await expectAt(viewer, viewer.tableCard('Carta boca abajo'), spot)
    await expect(viewer.deck).toHaveAccessibleName('Mazo (39)')
  }
  await expect(ana.hand).toHaveCount(0)

  // The next card can be dragged too, and a plain click still draws.
  await ana.drag(ana.deck, await ana.tablePoint(0.7, 0.4))
  await expect(bob.tableCards).toHaveCount(2)
  await ana.deck.click()
  await expect(ana.hand).toHaveCount(1)
})

test('discard → table: the top card lands face up where I drop it', async () => {
  await ana.takeFromDeck('Bomba', 'Hielo')
  await ana.handAction(0, 'Descartar')
  await expect(ana.hand).toHaveCount(1)
  await ana.handAction(0, 'Descartar')
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (2)')

  await ana.drag(ana.discardPile, await ana.tablePoint(spot.x, spot.y))
  await expectAt(ana, ana.tableCard('Hielo'), spot)
  await expectAt(bob, bob.tableCard('Hielo'), spot)
  await expect(bob.discardPile).toHaveAccessibleName('Descarte (1)')
  await expect(ana.searchDialog).toHaveCount(0) // a drag is not a click
})

test('dropping a pile card anywhere but the table puts it back', async () => {
  await ana.drag(ana.deck, await centerOf(ana.page.getByRole('region', { name: 'Mi mano' })))
  // Nothing should happen, so prove it by doing something afterwards.
  await ana.deck.click()
  await expect(ana.hand).toHaveCount(1)
  await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
  await expect(ana.tableCards).toHaveCount(0)
})

test('table → table: moves the card for the other player too', async () => {
  await ana.dragFromDeck(await ana.tablePoint(0.7, 0.7))
  const card = ana.tableCard('Carta boca abajo')
  await expect(card).toHaveCount(1)
  await ana.drag(card, await ana.tablePoint(spot.x, spot.y))
  await expectAt(ana, card, spot)
  await expectAt(bob, bob.tableCard('Carta boca abajo'), spot)
  await expect(card).toHaveAttribute('aria-pressed', 'false') // a drag is not a click
})

test.describe('from my hand', () => {
  test.beforeEach(async () => {
    await ana.takeFromDeck('Bomba', 'Hielo', 'Escudo')
  })

  test('hand → table: plays the card face up where I drop it', async () => {
    await ana.drag(ana.hand.nth(1), await ana.tablePoint(spot.x, spot.y))
    await expectAt(ana, ana.tableCard('Hielo'), spot)
    await expectAt(bob, bob.tableCard('Hielo'), spot)
    await expect.poll(() => ana.handNames()).toEqual(['Bomba', 'Escudo'])
  })

  test('hand → table: a card flipped in my hand lands face down, and nobody sees it', async () => {
    await ana.hand.nth(1).click()
    await ana.page.getByRole('button', { name: 'Voltear' }).click()
    await expect.poll(() => ana.handNames()).toEqual(['Bomba', 'Carta boca abajo', 'Escudo'])

    // Moving it within the hand keeps it face down.
    await ana.drag(ana.hand.nth(1), await centerOf(ana.hand.nth(0)))
    await expect.poll(() => ana.handNames()).toEqual(['Carta boca abajo', 'Bomba', 'Escudo'])

    await ana.drag(ana.hand.nth(0), await ana.tablePoint(spot.x, spot.y))
    await expectAt(bob, bob.tableCard('Carta boca abajo'), spot)
    await expectAt(ana, ana.tableCard('Carta boca abajo'), spot)

    // Until someone turns it over.
    await bob.tableAction(bob.tableCard('Carta boca abajo'), 'Voltear')
    await expect(ana.tableCard('Hielo')).toBeVisible()
    await expect(bob.tableCard('Hielo')).toBeVisible()
  })

  test('reordering keeps the new order after a reload', async () => {
    await ana.drag(ana.hand.nth(0), await centerOf(ana.hand.nth(2)))
    await expect.poll(() => ana.handNames()).toEqual(['Hielo', 'Escudo', 'Bomba'])
    await ana.page.reload()
    await expect.poll(() => ana.handNames()).toEqual(['Hielo', 'Escudo', 'Bomba'])
  })

  test('reordering still works after dragging a card out across the others', async () => {
    // Pass over the first card on the way to the table, so the others get renumbered.
    const first = await centerOf(ana.hand.nth(0))
    const start = await ana.startDrag(ana.hand.nth(2), first)
    const target = await ana.tablePoint(spot.x, spot.y)
    await start.moveTo(target)
    await start.drop()
    await expect(bob.tableCard('Escudo')).toHaveCount(1)
    await expect.poll(() => ana.handNames()).toEqual(['Bomba', 'Hielo'])

    await ana.drag(ana.hand.nth(0), await centerOf(ana.hand.nth(1)))
    await expect.poll(() => ana.handNames()).toEqual(['Hielo', 'Bomba'])
    await ana.page.reload()
    await expect.poll(() => ana.handNames()).toEqual(['Hielo', 'Bomba'])
  })

  test('reordering with the keyboard', async ({ isMobile }) => {
    test.skip(isMobile, 'phones have no keyboard')
    await ana.hand.nth(0).focus()
    await ana.page.keyboard.press('Space')
    await expect(ana.page.getByText('Bomba: levantada')).toBeAttached()
    await ana.page.keyboard.press('ArrowRight')
    await expect.poll(() => ana.handNames()).toEqual(['Hielo', 'Bomba', 'Escudo'])
    await ana.page.keyboard.press('Space')
    await expect(ana.page.getByText('Bomba: soltada, posición 2')).toBeAttached()
    await ana.page.reload()
    await expect.poll(() => ana.handNames()).toEqual(['Hielo', 'Bomba', 'Escudo'])
  })
})

test('if someone takes the card I am dragging, nothing breaks', async () => {
  await ana.dragFromDeck(await ana.tablePoint(0.7, 0.4))
  await expect(bob.tableCards).toHaveCount(1)
  const drag = await ana.startDrag(ana.tableCards, await ana.tablePoint(spot.x, spot.y))
  await bob.tableAction(bob.tableCard('Carta boca abajo'), 'A mi mano')
  await expect(ana.seat(bob)).toContainText('1 cartas')
  await drag.drop()

  await expect(ana.tableCards).toHaveCount(0)
  await ana.drag(ana.deck, await ana.tablePoint(spot.x, spot.y))
  await expectAt(ana, ana.tableCard('Carta boca abajo'), spot)
})

test('swiping the hand scrolls it instead of picking up a card', async ({ isMobile }) => {
  test.skip(!isMobile, 'touch only')
  await ana.draw(12)
  await expect(ana.hand).toHaveCount(12)
  const names = await ana.handNames()
  const from = await centerOf(ana.hand.nth(3))
  await ana.drag(ana.hand.nth(3), { x: from.x - 200, y: from.y }, { holdMs: 0 })
  const hand = ana.page.getByRole('region', { name: 'Mi mano' })
  await expect.poll(() => hand.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50)
  expect(await ana.handNames()).toEqual(names)
})

test.describe('focus after a drop', () => {
  test('goes to the dropped card, wherever it came from', async () => {
    const at = (x: number) => ana.tablePoint(x, 0.4)

    // First, while they are surely in the deck: there is only one of each.
    await ana.takeFromDeck('Bomba', 'Hielo')
    await ana.drag(ana.deck, await at(0.2))
    const fromDeck = ana.tableCard('Carta boca abajo')
    await expect(fromDeck).toBeFocused()

    await ana.handAction(0, 'Descartar')
    await expect(ana.hand).toHaveCount(1)
    await ana.drag(ana.discardPile, await at(0.4))
    await expect(ana.tableCard('Bomba')).toBeFocused()

    await ana.drag(ana.hand.first(), await at(0.6))
    await expect(ana.tableCard('Hielo')).toBeFocused()

    await ana.drag(fromDeck, await at(0.8))
    await expect(fromDeck).toBeFocused()
    // Focused, not selected: the action bar would cover the table.
    await expect(ana.page.getByRole('toolbar')).toHaveCount(0)
  })

  test('Enter after dragging from the deck selects that card instead of drawing', async () => {
    await ana.drag(ana.deck, await ana.tablePoint(spot.x, spot.y))
    await expect(ana.tableCard('Carta boca abajo')).toBeFocused()
    await ana.page.keyboard.press('Enter')
    await expect(ana.page.getByRole('toolbar')).toBeVisible()
    await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
    await expect(ana.hand).toHaveCount(0)
  })

  test('Enter selects a table card also while I hold cards', async () => {
    // The hand's keyboard dragging must not leak to the table cards.
    await ana.takeFromDeck('Bomba', 'Hielo')
    await ana.drag(ana.hand.first(), await ana.tablePoint(spot.x, spot.y))
    await expect(ana.tableCard('Bomba')).toBeFocused()
    await ana.page.keyboard.press('Enter')
    await expect(ana.tableCard('Bomba')).toHaveAttribute('aria-pressed', 'true')
    await expect(ana.page.getByRole('toolbar')).toBeVisible()
  })

  test('stays put when the drop does nothing', async () => {
    const hand = await centerOf(ana.page.getByRole('region', { name: 'Mi mano' }))
    await ana.deck.focus()
    await ana.drag(ana.deck, hand)
    await expect(ana.deck).toBeFocused()
  })
})
