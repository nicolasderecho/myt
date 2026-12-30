import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

test.describe('Lobby', () => {
  test('shows who I am playing as', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await expect(ana.page.getByText(`Jugando como ${ana.name}`)).toBeVisible()
    await ana.close()
  })

  test('a hosted game shows up for other players, who can join it', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()

    const bob = await Player.create(browser, testInfo, 'Bob')
    await expect(bob.lobbyRoom(ana.roomName)).toContainText('1/4 jugadores')
    await bob.joinGame(ana)

    // Both see both seats.
    for (const viewer of [ana, bob]) {
      await expect(viewer.seat(ana)).toBeVisible()
      await expect(viewer.seat(bob)).toBeVisible()
    }
    await ana.close()
    await bob.close()
  })

  test('a game created while I am in the lobby shows up when I refresh', async ({ browser }, testInfo) => {
    const bob = await Player.create(browser, testInfo, 'Bob')
    const refresh = bob.page.getByRole('button', { name: /^Actualizar/ })
    await expect(refresh).toBeDisabled() // it has just loaded

    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    await expect(refresh).toBeEnabled({ timeout: 15_000 }) // the real 10 s
    await expect(bob.lobbyRoom(ana.roomName)).toHaveCount(0)
    await refresh.click()
    await bob.joinGame(ana)
    await ana.close()
    await bob.close()
  })

  test('leaving returns to the lobby and marks me as disconnected', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    const bob = await Player.create(browser, testInfo, 'Bob')
    await bob.joinGame(ana)

    await bob.page.getByRole('button', { name: /salir/i }).click()
    await expect(bob.page.getByRole('button', { name: 'Crear partida' })).toBeVisible()
    await expect(ana.seat(bob)).toHaveClass(/offline/)
    await expect(bob.lobbyRoom(ana.roomName)).toContainText('1/4 jugadores') // not still counting me
    await ana.close()
    await bob.close()
  })

  test('a room takes 4 players, and a fifth is told that it is full', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    const others = await Promise.all(['Bob', 'Caro', 'Dani'].map((n) => Player.create(browser, testInfo, n)))
    await Promise.all(others.map((p) => p.joinGame(ana)))
    await expect(ana.page.getByRole('banner').getByRole('listitem')).toHaveCount(4)

    const eva = await Player.create(browser, testInfo, 'Eva')
    await expect(eva.lobbyRoom(ana.roomName).getByRole('button', { name: 'Llena' })).toBeDisabled()
    await eva.page.goto(ana.page.url()) // a direct link doesn't get in either
    await expect(eva.page.getByText('La sala está llena')).toBeVisible()
    await expect(ana.page.getByRole('banner').getByRole('listitem')).toHaveCount(4)

    // Reloading takes my own seat back, and a player without cards leaves room for another.
    const [bob] = others
    await bob.page.reload()
    await expect(bob.table).toBeVisible()
    await bob.page.getByRole('button', { name: /salir/i }).click()
    await expect(ana.seat(bob)).toHaveClass(/offline/)
    await eva.page.reload()
    await expect(eva.table).toBeVisible()
    await expect(ana.seat(eva)).toBeVisible()
    await expect(ana.seat(bob)).toHaveCount(0)
    await Promise.all([ana, eva, ...others].map((p) => p.close()))
  })

  test('the full room message leads back to the lobby', async ({ browser }, testInfo) => {
    const players = await Promise.all(['Ana', 'Bob', 'Caro', 'Dani'].map((n) => Player.create(browser, testInfo, n)))
    await players[0].hostGame()
    for (const p of players.slice(1)) {
      await p.page.goto(players[0].page.url())
      await expect(p.table).toBeVisible()
    }
    const eva = await Player.create(browser, testInfo, 'Eva')
    await eva.page.goto(players[0].page.url())
    await eva.page.getByRole('button', { name: 'Volver al inicio' }).click()
    await expect(eva.page.getByRole('button', { name: 'Crear partida' })).toBeVisible()
    await Promise.all([eva, ...players].map((p) => p.close()))
  })
})
