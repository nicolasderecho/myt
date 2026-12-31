import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

const pass = (player: Player) => player.page.getByRole('button', { name: 'Paso' })

test('the turn goes around the table, the same way for everybody', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  const eva = await Player.create(browser, testInfo, 'Eva')
  await eva.joinGame(ana)
  const players = [ana, bob, eva]
  await ana.start({ first: bob, direction: 'Antihorario' })

  // Clockwise from Ana: Bob, an empty seat, Eva. So the other way it is Bob, Ana, Eva.
  for (const current of [bob, ana, eva, bob]) {
    for (const viewer of players) {
      await expect(viewer.area(current)).toHaveClass(/current/)
      if (viewer === current) await expect(pass(viewer)).toBeEnabled()
      else await expect(pass(viewer)).toBeDisabled()
    }
    await pass(current).dblclick() // the second click must not pass for anyone else, nor be an error
    await expect(current.page.getByRole('alert')).toHaveCount(0)
  }

  // Ana now has the turn. She gives it back to Bob, the last who passed.
  await expect(ana.area(ana)).toHaveClass(/current/) // the dialog opens with what she sees now
  await ana.gameAction('Asignar turno')
  const dialog = ana.page.getByRole('dialog', { name: 'Asignar turno' })
  await expect(dialog.getByRole('radio', { name: ana.name })).toBeChecked()
  await expect(dialog.getByRole('radio', { name: 'Antihorario' })).toBeChecked()
  await dialog.getByRole('radio', { name: bob.name }).check()
  await dialog.getByRole('button', { name: 'Asignar', exact: true }).click()
  for (const viewer of players) await expect(viewer.area(bob)).toHaveClass(/current/)
  await expect(ana.hand).toHaveCount(3)
  for (const player of players) await player.close()
})
