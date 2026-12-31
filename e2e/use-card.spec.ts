import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test('Flash and Gema: Ana uses one, plays and consumes the other, and Bob is told', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.takeFromDeck('Flash', 'Gema')
  const button = (name: string) => ana.page.getByRole('toolbar', { name: /^Acciones/ }).getByRole('button', { name, exact: true })
  const notices = bob.page.getByRole('status', { name: 'Movimientos' })

  await ana.page.getByRole('button', { name: 'Flash', exact: true }).click()
  await button('Usar').click()
  await expect(notices).toContainText(`${ana.name} usó Flash`)
  await expect(ana.hand).toHaveCount(1)

  await ana.page.getByRole('button', { name: 'Gema', exact: true }).click()
  await expect(button('Jugar boca arriba')).toBeVisible()
  await expect(button('Consumir')).toHaveCount(0) // not yet: it isn't on the table
  await button('Jugar boca arriba').click()
  await ana.tableCards.first().click()
  await button('Consumir').click()
  await expect(notices).toContainText(`${ana.name} consumió Gema`)
  await expect(bob.tableCards).toHaveCount(0)
  await expect(notices).toBeEmpty({ timeout: 8000 })
  await ana.close()
  await bob.close()
})
