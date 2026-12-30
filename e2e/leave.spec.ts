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

const leave = (player: Player) => player.page.getByRole('button', { name: /salir/i }).click()
const inLobby = (player: Player) => expect(player.page.getByRole('button', { name: 'Crear partida' })).toBeVisible()

test('"Salir" asks, leaves my cards face down on the table and frees my seat', async () => {
  await bob.draw(2)
  await expect(ana.seat(bob)).toContainText('2 cartas')
  bob.page.once('dialog', (dialog) => dialog.accept())
  await leave(bob)
  await inLobby(bob)

  await expect(ana.seat(bob)).toHaveCount(0)
  await expect(ana.area(bob)).toHaveCount(0)
  await expect(ana.tableCard('Carta boca abajo')).toHaveCount(2)
  await expect(bob.lobbyRoom(ana.roomName)).toContainText('1/4 jugadores') // not still counting me

  // Coming back is like joining for the first time.
  await bob.joinGame(ana)
  await expect(ana.seat(bob)).toContainText('0 cartas')
  await expect(bob.hand).toHaveCount(0)
})

test('changing my mind keeps me in the room', async () => {
  await bob.draw(1)
  await expect(bob.hand).toHaveCount(1)
  bob.page.once('dialog', (dialog) => dialog.dismiss())
  await leave(bob)
  await bob.draw(1)
  await expect(bob.hand).toHaveCount(2)
})

test('the back button of the browser keeps my seat and my hand', async () => {
  await bob.draw(2)
  await expect(bob.hand).toHaveCount(2)
  await bob.page.goBack()
  await inLobby(bob)
  await expect(ana.seat(bob)).toHaveClass(/offline/)
  await bob.page.goForward()
  await expect(bob.hand).toHaveCount(2)
  await expect(ana.seat(bob)).not.toHaveClass(/offline/)
})

test('leaving in one tab also leaves in the others, which would take the seat again', async () => {
  const otherTab = await bob.context.newPage()
  await otherTab.goto(bob.page.url())
  await expect(otherTab.getByRole('region', { name: 'Mesa' })).toBeVisible()
  await leave(bob)
  await inLobby(bob)
  await expect(otherTab.getByRole('button', { name: 'Crear partida' })).toBeVisible()
  await expect(ana.seat(bob)).toHaveCount(0)
})
