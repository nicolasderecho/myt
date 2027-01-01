import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test('Ana recycles the discard pile by mistake and gets it back, and Bob is told', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  const undo = (player: Player) => player.page.getByRole('button', { name: /^Deshacer/ })
  const recycle = async () => {
    await ana.page.getByRole('button', { name: 'Opciones del descarte' }).click()
    await ana.page.getByRole('menuitem', { name: 'Barajar y mandar al mazo' }).click()
    await expect(bob.discardPile).toHaveAccessibleName('Descarte (0)')
  }

  await ana.takeFromDeck('Libros', 'Gema')
  for (const left of [1, 0]) {
    await ana.handAction(0, 'Descartar')
    await expect(ana.hand).toHaveCount(left)
  }
  await expect(undo(ana)).toBeDisabled()

  await recycle()
  await expect(undo(bob)).toBeDisabled()
  await ana.page.reload() // it is saved with the game
  await undo(ana).click()
  await expect(bob.page.getByRole('status', { name: 'Movimientos' })).toContainText(`${ana.name} deshizo`)
  await expect(bob.discardPile).toHaveAccessibleName('Descarte (2)')
  await expect(ana.deck).toHaveAccessibleName('Mazo (38)')
  await expect(undo(ana)).toBeDisabled()

  // Too late once somebody draws.
  await recycle()
  await expect(undo(ana)).toBeEnabled()
  await bob.draw(1)
  await expect(undo(ana)).toBeDisabled()
  await ana.close()
  await bob.close()
})
