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

test('Ana gets 3 orbs and forms a gem; Bob sees it all', async () => {
  for (let i = 1; i <= 3; i++) {
    await ana.supply('orbe').click()
    await expect(bob.tokensOf(ana)).toHaveAccessibleName(new RegExp(`: ${i} y 0$`))
  }
  await ana.tokenAction('Formar gema')
  for (const viewer of [ana, bob]) await expect(viewer.tokensOf(ana)).toHaveAccessibleName(/: 0 y 1$/)
  await expect(bob.tokensOf(bob)).toHaveAccessibleName(/: 0 y 0$/)
})

test('Interrupción: Ana pays an orb to Bob', async () => {
  await ana.supply('orbe').click()
  await ana.tokenAction('Descartar 1 orbe')
  await bob.supply('orbe').click()
  await expect(bob.tokensOf(ana)).toHaveAccessibleName(/: 0 y 0$/)
  await expect(ana.tokensOf(bob)).toHaveAccessibleName(/: 1 y 0$/)
})

test('they survive a reload, and a reset takes them away', async () => {
  await ana.supply('gema').click()
  await expect(ana.tokensOf(ana)).toHaveAccessibleName(/: 0 y 1$/)
  await ana.page.reload()
  await expect(ana.tokensOf(ana)).toHaveAccessibleName(/: 0 y 1$/)
  bob.page.on('dialog', (d) => d.accept())
  await bob.page.getByRole('button', { name: 'Reiniciar' }).click()
  await expect(ana.tokensOf(ana)).toHaveAccessibleName(/: 0 y 0$/)
})

test('the counts are one line at the edge of each corner', async () => {
  for (const player of [ana, bob]) {
    const area = (await ana.area(player).boundingBox())!
    const counts = (await ana.tokensOf(player).boundingBox())!
    expect(counts.height).toBeLessThan(45)
    const toEdge = player === ana ? area.y + area.height - (counts.y + counts.height) : counts.y - area.y
    expect(toEdge).toBeGreaterThanOrEqual(0)
    expect(toEdge).toBeLessThan(40)
  }
})

test('a card on my counts does not cover them', async () => {
  await ana.supply('orbe').click()
  const box = (await ana.tokensOf(ana).boundingBox())!
  await ana.dragFromDeck({ x: box.x + box.width / 2, y: box.y })
  await ana.tokenAction('Descartar 1 orbe')
  await expect(ana.tokensOf(ana)).toHaveAccessibleName(/: 0 y 0$/)
})
