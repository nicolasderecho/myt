import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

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

test('searching the deck: only I see it, others see that I am searching', async () => {
  await ana.search(ana.deck)
  await expect(ana.searchDialog).toHaveAccessibleName('Mazo (40)')
  await expect(ana.searchCards).toHaveCount(40)
  await expect(bob.seat(ana)).toContainText('buscando en el mazo')
  await expect(bob.searchDialog).toHaveCount(0)

  // The dialog stays open, so several cards can be taken in one search.
  await ana.searchAction('Bomba', 'A mi mano')
  await expect(ana.searchCards).toHaveCount(39)
  await ana.searchAction('Hielo', 'A mi mano')
  await expect(ana.searchCards).toHaveCount(38)

  await ana.page.keyboard.press('Escape')
  await expect(ana.searchDialog).toHaveCount(0)
  await expect(bob.seat(ana)).not.toContainText('buscando')
  await expect(ana.hand).toHaveCount(2)
  await expect(bob.deck).toHaveAccessibleName('Mazo (38)')

  // It can be opened again after closing.
  await ana.search(ana.deck)
  await expect(ana.searchCards).toHaveCount(38)
})

test('searching the discard pile and taking a card back', async () => {
  await ana.draw(1)
  await ana.handAction(0, 'Descartar')
  await bob.search(bob.discardPile)
  await expect(bob.searchCards).toHaveCount(1)
  await bob.searchCards.first().click()
  await bob.searchDialog.getByRole('button', { name: 'A mi mano' }).click()
  await expect(bob.searchDialog).toHaveAccessibleName('Descarte (0)')
  await bob.searchDialog.getByRole('button', { name: 'Cerrar' }).click()
  await expect(bob.hand).toHaveCount(1)
})

test('Alt + hover zoom is visible on top of the search dialog', async ({ isMobile }) => {
  test.skip(isMobile, 'phones have no Alt key or hover')
  await ana.search(ana.deck)
  await ana.searchCards.first().hover()
  await ana.page.keyboard.down('Alt')
  // A modal <dialog> covers everything outside it, whatever the z-index.
  await expect(ana.searchDialog.getByRole('img', { name: /\(ampliada\)$/ })).toBeVisible()
})
