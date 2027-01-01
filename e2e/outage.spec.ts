import { expect, test, type WebSocketRoute } from '@playwright/test'
import { Player } from './support/player.ts'

/** The real limit can't be reached here, so what the server would say is faked. */
const DAILY_LIMIT_CODE = 4029

test.describe('In the lobby', () => {
  test.use({ timezoneId: 'America/Argentina/Buenos_Aires' })

  test('the daily limit is explained, with the time in my time zone', async ({ page }) => {
    await page.clock.setFixedTime('2027-01-01T20:00:00Z')
    await page.route('**/api/rooms', (route) => route.fulfill({ status: 429 }))
    await page.goto('/')
    const dialog = page.getByRole('alertdialog', { name: 'Se alcanzó el límite diario del servidor' })
    await expect(dialog).toContainText('Vas a poder volver a jugar hoy a las 21:00')
    await dialog.getByRole('button', { name: 'Cerrar' }).click()
    const banner = page.getByRole('status')
    await expect(banner).toContainText('hoy a las 21:00')
    await expect(banner).toBeInViewport({ ratio: 1 })

    await page.unroute('**/api/rooms')
    await banner.getByRole('button', { name: 'Reintentar' }).click()
    await expect(banner).toHaveCount(0)
  })
})

test.describe('In a room', () => {
  let ana: Player
  let connections: number
  /** What to do with the next connections, and with what Ana sends. */
  let onConnect: (ws: WebSocketRoute) => boolean
  let onSend: (ws: WebSocketRoute) => boolean

  test.beforeEach(async ({ browser }, testInfo) => {
    connections = 0
    onConnect = onSend = () => false
    ana = await Player.create(browser, testInfo, 'Ana', { showPlayers: null })
    await ana.context.routeWebSocket(/\/api\/rooms\//, (ws) => {
      connections++
      if (onConnect(ws)) return
      const server = ws.connectToServer()
      ws.onMessage((message) => {
        if (!onSend(ws)) server.send(message)
      })
    })
    await ana.hostGame()
  })
  test.afterEach(() => ana.close())

  const retry = async () => {
    onConnect = onSend = () => false
    await ana.page.getByRole('button', { name: 'Reintentar' }).click()
    await expect(ana.table).toBeVisible()
    await expect(ana.page.getByText('Reconectando…')).toHaveCount(0)
  }

  test('entering with the limit reached says so, and does not keep trying', async () => {
    onConnect = (ws) => (void ws.close({ code: DAILY_LIMIT_CODE }), true)
    await ana.page.reload()
    await expect(ana.question).toContainText('límite diario')
    await ana.confirm('Cerrar')
    await expect(ana.page.getByRole('heading', { name: 'No se pudo entrar a la mesa' })).toBeVisible()
    const before = connections
    await ana.page.waitForTimeout(6_000) // longer than the first wait to reconnect
    expect(connections).toBe(before)
    await retry()
  })

  test('a move that cannot be saved goes back, and the table can still be looked at', async ({ isMobile }) => {
    if (isMobile) await ana.page.setViewportSize({ width: 320, height: 640 }) // the least room for the banner
    await ana.draw(1)
    await expect(ana.hand).toHaveCount(1)
    onSend = (ws) => (ws.send(JSON.stringify({ type: 'outage', outage: 'dailyLimit' })), true)
    await ana.drag(ana.deck, await ana.tablePoint(0.5, 0.4))
    await expect(ana.question).toContainText('límite diario')
    await ana.confirm('Cerrar')
    await expect(ana.tableCards).toHaveCount(0)
    await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
    await ana.draw(1) // does nothing
    await expect(ana.hand).toHaveCount(1)
    await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
    // The banner doesn't cover the menu, which on phones has the way out.
    const menu = ana.page.getByRole('button', { name: 'Menú', exact: true })
    await menu.click({ timeout: 3_000 })
    await ana.page.keyboard.press('Escape')

    await retry()
    await ana.draw(1)
    await expect(ana.hand).toHaveCount(2)
  })

  test('if it keeps failing for an unknown reason, says that the server is not available', async () => {
    onConnect = (ws) => (void ws.close({ code: 1011 }), true)
    await ana.page.reload()
    await expect(ana.question).toContainText('El servidor no está disponible', { timeout: 25_000 })
    await retry()
  })

  test('a move that is never answered does not stay as if it was done', async () => {
    onSend = () => true // lost
    await ana.drag(ana.deck, await ana.tablePoint(0.5, 0.4))
    await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
    await expect(ana.deck).toHaveAccessibleName('Mazo (40)', { timeout: 20_000 })
    expect(connections).toBe(2)
  })
})
