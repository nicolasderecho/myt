import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test('everybody sees how many turns the Bomba has been on the table, and that it explodes', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.takeFromDeck('Bomba')
  await ana.handAction(0, 'Jugar boca arriba')
  await expect(bob.tableCard('Bomba')).toHaveAccessibleDescription('1 gema roja, contador: 0')

  await ana.tableCard('Bomba').click()
  const add = ana.page.getByRole('button', { name: 'Sumar al contador' })
  await add.click()
  await add.click()
  await expect(bob.tableCard('Bomba')).toHaveAccessibleDescription('1 gema roja, contador: 2')

  await ana.barAction('Explotar')
  await expect(bob.page.getByRole('status', { name: 'Movimientos' })).toContainText(`${ana.name} hizo explotar Bomba`)
  await expect(bob.discardPile).toHaveAccessibleName('Descarte (1)')
  await ana.close()
  await bob.close()
})
