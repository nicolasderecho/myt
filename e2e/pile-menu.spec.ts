import { expect, test } from '@playwright/test'
import { Player, centerOf } from './support/player.ts'

let ana: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(1)
  await ana.handAction(0, 'Descartar')
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (1)')
})

test.afterEach(() => ana.close())

// Real clicks at a position, since the point is what the click lands on.
// The top left corner of a pile isn't covered by its menu.
for (const pile of ['deck', 'discardPile'] as const) {
  test(`with the menu of the ${pile} open, clicking the pile only closes the menu`, async () => {
    const menu = ana.page.getByRole('menu')
    await ana[pile].click({ button: 'right' })
    await expect(menu).toBeVisible()
    const box = (await ana[pile].boundingBox())!
    await ana.page.mouse.click(box.x + 5, box.y + 5)
    await expect(menu).toHaveCount(0)

    // Prove nothing happened by doing something afterwards. Draw 3, not 1: after an
    // accidental draw the hand would go 1 → 4, so it could never pass by accident.
    await expect(ana.searchDialog).toHaveCount(0)
    await ana.draw(3)
    await expect(ana.hand).toHaveCount(3)
  })
}

test('the ⋯ button opens the menu of the deck next to it, without drawing', async () => {
  const more = ana.page.getByRole('button', { name: 'Opciones del mazo' })
  // From the keyboard there is no pointer position to open the menu at.
  await more.press('Enter')
  const [button, menu] = [(await more.boundingBox())!, (await ana.page.getByRole('menu').boundingBox())!]
  expect(Math.abs(menu.y - (button.y + button.height))).toBeLessThan(10)
  await ana.page.keyboard.press('Escape')

  await more.click()
  await ana.page.getByRole('menuitem', { name: 'Ver las primeras…' }).click()
  await expect(ana.searchDialog).toBeVisible()
  await expect(ana.deck).toHaveCount(1)
  await expect(ana.hand).toHaveCount(0)
})

test('when the deck runs out, the discard pile becomes the new deck', async () => {
  await ana.draw(39)
  await expect(ana.deck).toHaveAccessibleName('Mazo (0)')
  await ana.page.getByRole('button', { name: 'Opciones del descarte' }).click()
  await ana.page.getByRole('menuitem', { name: 'Barajar y mandar al mazo' }).click()
  await expect(ana.deck).toHaveAccessibleName('Mazo (1)')
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (0)')
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(40)
})

test('clicking a card on the table with the menu open does not select it', async () => {
  await ana.dragFromDeck(await ana.tablePoint(0.3, 0.7))
  await ana.deck.click({ button: 'right' })
  const card = await centerOf(ana.tableCards)
  await ana.page.mouse.click(card.x, card.y)
  await expect(ana.page.getByRole('menu')).toHaveCount(0)
  await expect(ana.tableCards).toHaveAttribute('aria-pressed', 'false')
})

// A long name and nobody else: the bar has just enough room until the text appears.
test('the table does not move when the players bar says that I am searching', async ({ browser }, testInfo) => {
  const player = await Player.create(browser, testInfo, 'Nigromante')
  await player.hostGame()
  const before = await player.table.boundingBox()
  await player.search(player.deck)
  await expect(player.seat(player).getByText('buscando en el mazo')).toBeAttached()
  expect(await player.table.boundingBox()).toEqual(before)
  await player.close()
})
