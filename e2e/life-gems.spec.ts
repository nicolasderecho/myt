import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test('an object shows its red gems to everybody; without any, it waits to be discarded', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.takeFromDeck('Generador')
  await ana.handAction(0, 'Jugar boca arriba')

  const gems = (player: Player) => player.tableCard('Generador')
  await expect(gems(bob)).toHaveAccessibleDescription('1 gema roja')

  // A card of the expansion adds one, and then two attacks.
  await gems(ana).click()
  await ana.page.getByRole('button', { name: 'Agregar gema roja' }).click()
  await expect(gems(bob)).toHaveAccessibleDescription('2 gemas rojas')
  const remove = ana.page.getByRole('button', { name: 'Quitar gema roja' })
  await remove.click()
  await remove.click()
  await expect(gems(bob)).toHaveAccessibleDescription('Sin gemas rojas')
  await expect(remove).toBeDisabled()

  await ana.page.getByRole('toolbar').getByRole('button', { name: 'Descartar' }).click()
  await expect(bob.tableCards).toHaveCount(0)
  await ana.close()
  await bob.close()
})
