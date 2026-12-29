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
    await expect(bob.lobbyRoom(ana.roomName)).toContainText('1 jugador')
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
    await expect(bob.lobbyRoom(ana.roomName)).toContainText('1 jugador') // not still counting me
    await ana.close()
    await bob.close()
  })
})
