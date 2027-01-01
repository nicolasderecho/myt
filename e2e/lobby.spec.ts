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

  test('a link to a room that does not exist says so, and leads back to the lobby', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    for (const visit of ['the first time', 'again: looking at it must not create it']) {
      await test.step(visit, async () => {
        await ana.page.goto('/room/old-room')
        await expect(ana.page.getByRole('heading', { name: 'Esta mesa ya no existe' })).toBeVisible()
      })
    }
    await ana.page.getByRole('button', { name: 'Volver al inicio' }).click()
    await expect(ana.page.getByRole('button', { name: 'Crear partida' })).toBeVisible()
    await ana.close()
  })

  test('a room that was left empty is still there for a while', async ({ browser }, testInfo) => {
    const ana = await Player.create(browser, testInfo, 'Ana')
    await ana.hostGame()
    await ana.draw(2)
    await expect(ana.hand).toHaveCount(2)
    const url = ana.page.url()
    await ana.page.goto('/')
    await expect(ana.page.getByRole('button', { name: 'Crear partida' })).toBeVisible()
    await ana.page.goto(url)
    await expect(ana.hand).toHaveCount(2)
    await ana.close()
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
    await bob.page.goto('about:blank') // like closing the tab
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

test('a room can have its own name', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  const roomName = `Viernes de ${ana.name}`
  await ana.hostGame({ roomName })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await expect(bob.lobbyRoom(roomName)).toContainText('1/4 jugadores')
  await ana.close()
  await bob.close()
})

test('a private room is not in the list, but its link works', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ isPrivate: true })
  const eva = await Player.create(browser, testInfo, 'Eva')
  await eva.hostGame() // a public one, created later: once it is listed, the other would be too
  const bob = await Player.create(browser, testInfo, 'Bob')
  await expect(bob.lobbyRoom(eva.roomName)).toBeVisible()
  await expect(bob.lobbyRoom(ana.name)).toHaveCount(0)

  await ana.gameAction('Compartir')
  await ana.context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await ana.page.getByRole('button', { name: 'Copiar link' }).click()
  await expect(ana.page.getByRole('dialog').getByRole('status')).toHaveText('¡Link copiado!')
  const link = await ana.page.evaluate<string>('navigator.clipboard.readText()')
  await bob.page.goto(link)
  await expect(ana.seat(bob)).toBeVisible()
  for (const player of [ana, eva, bob]) await player.close()
})
