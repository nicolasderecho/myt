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
  await leave(bob)
  await bob.confirm('Salir')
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

test('my barriers stay on the table with my hand', async () => {
  await ana.start()
  await expect(bob.hand).toHaveCount(3)
  await leave(bob)
  await bob.confirm('Salir')
  await expect(ana.tableCard('Carta boca abajo')).toHaveCount(5)
})

test('changing my mind keeps me in the room', async () => {
  await bob.draw(1)
  await expect(bob.hand).toHaveCount(1)
  await leave(bob)
  await expect(bob.question.getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await bob.page.keyboard.press('Enter') // by accident
  await expect(bob.question).toHaveCount(0)
  await leave(bob)
  await bob.page.keyboard.press('Escape')
  await expect(bob.question).toHaveCount(0)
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

test('anyone can remove a player who closed the tab, and they can come back', async () => {
  await bob.draw(2)
  await expect(ana.seat(bob)).toContainText('2 cartas')
  const remove = ana.page.getByRole('button', { name: `Sacar a ${bob.name}` })
  await expect(remove).toHaveCount(0) // still connected

  const url = bob.page.url()
  const tableBefore = await ana.table.boundingBox()
  await bob.page.goto('about:blank')
  await expect(remove).toBeVisible()
  expect(await ana.table.boundingBox()).toEqual(tableBefore) // the ✕ doesn't push the table

  await remove.click()
  await ana.confirm('Sacar')
  await expect(ana.seat(bob)).toHaveCount(0)
  await expect(ana.tableCard('Carta boca abajo')).toHaveCount(2)

  await bob.page.goto(url)
  await expect(ana.seat(bob)).toContainText('0 cartas')
  await bob.tableAction(bob.tableCards.first(), 'A mi mano')
  await expect(bob.hand).toHaveCount(1)
})

test('someone who comes back while I decide is not removed', async () => {
  await bob.draw(1)
  await expect(bob.hand).toHaveCount(1)
  const url = bob.page.url()
  await bob.page.goto('about:blank')
  await ana.page.getByRole('button', { name: `Sacar a ${bob.name}` }).click()
  await expect(ana.question).toBeVisible()
  await bob.page.goto(url)
  await expect(ana.question).toHaveCount(0) // nothing to decide any more
  await expect(bob.hand).toHaveCount(1)
  await expect(ana.seat(bob)).not.toHaveClass(/offline/)
})

test('"Salir" is as high as the names next to it, and nothing in that bar is cut off', async () => {
  const button = ana.page.getByRole('button', { name: /salir/i })
  await expect(ana.seat(bob)).toBeVisible()
  const [leaveBox, nameBox] = [await button.boundingBox(), await ana.seat(bob).boundingBox()]
  expect(leaveBox!.height).toBeCloseTo(nameBox!.height, 0)
  expect(leaveBox!.y).toBeCloseTo(nameBox!.y, 0)
  // The bar scrolls sideways, so it would also hide (or scroll) what is higher than itself.
  const hidden = await ana.page.getByRole('banner').evaluate((bar) => bar.scrollHeight - bar.clientHeight)
  expect(hidden).toBe(0)
})
