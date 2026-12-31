import { expect, test } from '@playwright/test'
import { Player, centerOf } from './support/player.ts'

let ana: Player
let bob: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Hechicera Sombría', { showPlayers: null })
  await ana.hostGame()
  bob = await Player.create(browser, testInfo, 'Alquimista Helado', { showPlayers: false })
  await bob.joinGame(ana)
})

test.afterEach(async () => {
  await ana.close()
  await bob.close()
})

test('starts hidden only on phones, gives its room to the table, and remembers my choice', async ({ isMobile }) => {
  const row = ana.page.getByRole('banner')
  const toggle = async () => {
    await ana.gameAction('Opciones')
    await ana.page.getByRole('checkbox', { name: 'Mostrar jugadores' }).click()
    await ana.page.keyboard.press('Escape')
  }
  const tableHeight = async () => (await ana.table.boundingBox())!.height

  if (isMobile) await toggle()
  await expect(row).toBeVisible()
  const withRow = await tableHeight()
  await toggle()
  await expect(row).toHaveCount(0)
  expect(await tableHeight()).toBeGreaterThan(withRow + 30)
  await ana.page.reload()
  await expect(ana.table).toBeVisible()
  await expect(row).toHaveCount(0)
})

test('without it, the corner says how many cards I have and that I am searching, over the cards', async () => {
  await ana.draw(2)
  await expect(bob.handSizeOf(ana)).toHaveText('2')

  // A card right on the name, where the notice will be.
  const area = (await bob.area(ana).boundingBox())!
  await bob.dragFromDeck({ x: area.x + 40, y: area.y + 30 })
  await ana.search(ana.deck)
  const notice = bob.page.getByText('(buscando en el mazo)')
  await expect(notice).toBeVisible()
  const { x, y, width, height } = (await notice.boundingBox())!
  expect(x + width).toBeLessThanOrEqual(area.x + area.width)
  // What is drawn there: with `pointer-events` on, so that the browser counts it.
  await bob.page.addStyleTag({ content: '.corner-layer * { pointer-events: auto !important }' })
  const onTop = await bob.page.evaluate<string>(
    `document.elementFromPoint(${x + width / 2}, ${y + height / 2}).textContent`,
  )
  expect(onTop).toBe('(buscando en el mazo)')
})

test('without it, cards fly to the corner of the player', async () => {
  await expect(bob.handSizeOf(ana)).toHaveText('0')
  await bob.page.evaluate(`
    new MutationObserver((records) => {
      const el = records.flatMap((r) => [...r.addedNodes]).find((n) => n.matches?.('.card-flight'))
      if (!el) return
      const [animation] = el.getAnimations()
      animation.currentTime = animation.effect.getComputedTiming().endTime - 0.01
      const r = el.getBoundingClientRect()
      window.landed_ = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }).observe(document.body, { childList: true })
  `)
  await ana.deck.click()
  const landed = () => bob.page.evaluate<{ x: number; y: number } | undefined>('window.landed_')
  await expect.poll(landed).toBeTruthy()
  const [end, corner] = [(await landed())!, await centerOf(bob.handSizeOf(ana).locator('img'))]
  expect(Math.hypot(end.x - corner.x, end.y - corner.y)).toBeLessThan(5)
})

test('"Salir" is also in the menu', async () => {
  await bob.gameAction('Salir')
  await expect(bob.page.getByRole('button', { name: 'Crear partida' })).toBeVisible()
  await expect(ana.area(bob)).toHaveCount(0)
})

test('the counts fit in the corners of the narrowest phones', async ({ isMobile }) => {
  test.skip(!isMobile, 'there is room elsewhere')
  await bob.page.setViewportSize({ width: 320, height: 568 })
  await ana.start()
  for (const player of [ana, bob]) {
    await expect(bob.barriersOf(player)).toBeVisible()
    const area = (await bob.area(player).boundingBox())!
    const last = (await bob.tokensOf(player).boundingBox())!
    expect(last.x + last.width).toBeLessThanOrEqual(area.x + area.width)
  }
})

test('the background is only mine, and its image is loaded only if I choose it', async () => {
  const image = (player: Player) =>
    player.table.evaluate((table) => (globalThis as any).getComputedStyle(table).backgroundImage as string)
  const loaded: string[] = []
  ana.page.on('response', (r) => r.ok() && loaded.push(new URL(r.url()).pathname))
  expect(await image(ana)).toContain('gradient')

  await ana.gameAction('Opciones')
  await ana.page.getByRole('radio', { name: 'Madera marrón' }).check()
  await expect.poll(() => image(ana)).toContain('/tables/brown-wood.webp')
  await expect.poll(() => loaded).toContain('/tables/brown-wood.webp')
  expect(loaded).not.toContain('/tables/dark-wood.webp')
  await ana.page.reload()
  await expect(ana.table).toBeVisible()
  expect(await image(ana)).toContain('/tables/brown-wood.webp')
  expect(await image(bob)).toContain('gradient')
})
