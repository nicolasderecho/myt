import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

let ana: Player
let bob: Player
let eva: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  eva = await Player.create(browser, testInfo, 'Eva')
  await eva.joinGame(ana)
  await ana.draw(3)
  await expect(ana.hand).toHaveCount(3)
})

test.afterEach(async () => {
  for (const player of [ana, bob, eva]) await player.close()
})

test('Asaltar: Bob sees the hand of Ana and keeps one card; Eva only sees that it happens', async () => {
  const [a, b, c] = await ana.handNames()
  await ana.showHand(bob)
  await expect(bob.searchCards).toHaveCount(3)
  await expect(eva.seat(bob)).toContainText(`mirando 3 cartas de ${ana.name}`)
  await expect(eva.searchDialog).toHaveCount(0)

  await bob.searchCards.nth(1).click()
  await bob.searchDialog.getByRole('button', { name: 'Quedármela' }).click()
  await expect(bob.searchDialog).toHaveCount(0)
  await expect.poll(() => bob.handNames()).toEqual([b])
  await expect.poll(() => ana.handNames()).toEqual([a, c])
  await expect(eva.seat(bob)).not.toContainText('mirando')
})

test('Espía with the rule of the expansion: only one card is shown, and nothing moves', async () => {
  const names = await ana.handNames()
  await ana.showHand(bob, { leaveOut: [0, 2] })
  await expect(bob.searchCards).toHaveCount(1)
  await expect(bob.searchCards.getByRole('img')).toHaveAccessibleName(names[1]!)
  // On phones the back button does the same.
  await bob.page.keyboard.press('Escape')
  await expect(bob.searchDialog).toHaveCount(0)
  await expect(ana.page.getByRole('button', { name: 'Mostrar', exact: true })).toBeVisible()
  expect(await ana.handNames()).toEqual(names)
})

test('Ana can stop showing, and it also stops if she reloads', async () => {
  await ana.showHand(bob)
  await expect(bob.searchDialog).toBeVisible()
  await ana.page.getByRole('button', { name: 'Dejar de mostrar' }).click()
  await expect(bob.searchDialog).toHaveCount(0)

  await ana.showHand(bob)
  await expect(bob.searchDialog).toBeVisible()
  await ana.page.reload()
  await expect(bob.searchDialog).toHaveCount(0)
  await expect(ana.hand).toHaveCount(3)
})
