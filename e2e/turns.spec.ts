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
  for (const player of players) await player.close()
})
