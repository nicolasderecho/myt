import { expect, test, type Page } from '@playwright/test'
import { Player } from './support/player.ts'

async function changeName(page: Page, name: string) {
  await page.getByRole('button', { name: /^Cambiar mi nombre/ }).click()
  await page.getByRole('textbox', { name: 'Tu nombre' }).fill(name)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
const names = (page: Page) => page.getByRole('banner').getByRole('listitem')
/** Unique, because parallel tests share the lobby. */
const unique = (name: string) => `${name} ${Math.random().toString(36).slice(2, 8)}`

test('a name changed in the lobby is used for my room, and remembered', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  const name = unique('Anita')
  await changeName(ana.page, name)
  await expect(ana.page.getByText(`Jugando como ${name}`)).toBeVisible()
  const saved = await ana.page.evaluate(() => localStorage.getItem('myt.identity'))
  expect(JSON.parse(saved!).name).toBe(name)

  await ana.hostGame()
  await expect(names(ana.page)).toContainText([name])
  const bob = await Player.create(browser, testInfo, 'Bob')
  await expect(bob.lobbyRoom(`Mesa de ${name}`)).toBeVisible()
  await Promise.all([ana.close(), bob.close()])
})

test('changing it during a game: everyone sees it, my cards stay and the connection too', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  let connections = 0
  bob.page.on('websocket', (ws) => void (ws.url().includes('/api/rooms/') && connections++))
  await bob.joinGame(ana)
  await bob.draw(2)
  await expect(bob.hand).toHaveCount(2)
  const before = await bob.table.boundingBox()

  await changeName(bob.page, 'Roberto')
  for (const { page } of [ana, bob]) {
    await expect(names(page).nth(1)).toContainText('Roberto')
    await expect(page.getByRole('group', { name: 'Zona de Roberto' })).toBeVisible()
  }
  await expect(bob.hand).toHaveCount(2)
  expect(await bob.table.boundingBox()).toEqual(before)
  expect(connections).toBe(1)
  await Promise.all([ana.close(), bob.close()])
})

test('the new name survives a lost connection', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  // Lets the test cut the connection, as a network problem would.
  let cut = async () => {}
  let connections = 0
  await ana.context.routeWebSocket(/\/api\/rooms\//, (ws) => {
    ws.connectToServer()
    connections++
    cut = () => ws.close({ code: 4999 })
  })
  await ana.hostGame()
  await changeName(ana.page, 'Anita')
  await expect(names(ana.page)).toContainText(['Anita'])
  await cut()
  await expect.poll(() => connections, { timeout: 15_000 }).toBe(2)
  await expect(ana.page.getByText('Reconectando…')).toHaveCount(0)
  await ana.draw(1) // an answer from the server, so the name shown is the one it has
  await expect(ana.hand).toHaveCount(1)
  await expect(names(ana.page)).toContainText(['Anita'])
  await ana.close()
})
