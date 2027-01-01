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

test('Ana breaks her barriers with 3 gems each, drinks the beer, and they play again', async () => {
  await ana.start()
  for (const left of [1, 0]) {
    for (let i = 1; i <= 3; i++) {
      await ana.supply('gema').click()
      await expect(ana.tokensOf(ana)).toHaveAccessibleName(new RegExp(`: 0 y ${i}$`))
    }
    await ana.tokenAction('Romper barrera')
    await expect(ana.hand).toHaveCount(5 - left)
    await expect(bob.barriersOf(ana)).toHaveAccessibleName(left ? /: 1$/ : /cerveza/)
    await expect(bob.tokensOf(ana)).toHaveAccessibleName(/: 0 y 0$/)
  }

  for (let i = 1; i <= 3; i++) {
    await ana.supply('gema').click()
    await expect(ana.tokensOf(ana)).toHaveAccessibleName(new RegExp(`: 0 y ${i}$`))
  }
  await ana.tokenAction('Tomar cerveza')
  await ana.confirm('Tomar cerveza')
  await expect(ana.page.getByRole('dialog', { name: '¡Ganaste la cerveza!' })).toBeVisible()
  const news = bob.page.getByRole('dialog', { name: '¡Perdiste!' })
  await expect(news).toContainText(ana.name)
  await news.getByRole('button', { name: 'Cerrar' }).click()

  // Bob answers to the last gem, so it didn't count. Later she wins anyway, and he is told again.
  await ana.page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await ana.page.getByRole('button', { name: 'Deshacer «Tomar cerveza»' }).click()
  await expect(bob.page.getByRole('status', { name: 'Movimientos' })).toContainText('deshizo «Tomar cerveza»')
  await expect(bob.page.getByText('¡Ganó la cerveza!')).toHaveCount(0)
  await ana.tokenAction('Tomar cerveza')
  await ana.confirm('Tomar cerveza')
  await news.getByRole('button', { name: 'Cerrar' }).click()

  await bob.start()
  for (const player of [ana, bob]) {
    await expect(player.page.getByRole('dialog')).toHaveCount(0)
    await expect(player.hand).toHaveCount(3)
  }
})

test('a game started by hand, and a barrier broken by mistake', async () => {
  const count = (n: number) => expect(bob.barriersOf(ana)).toHaveAccessibleName(new RegExp(`: ${n}$`))
  for (const n of [1, 2]) {
    await ana.deckAction('Agregar barrera')
    await count(n)
  }
  await expect(ana.hand).toHaveCount(0)
  await expect(bob.deck).toHaveAccessibleName('Mazo (38)')

  for (let i = 1; i <= 3; i++) {
    await ana.supply('gema').click()
    await expect(ana.tokensOf(ana)).toHaveAccessibleName(new RegExp(`: 0 y ${i}$`))
  }
  await ana.tokenAction('Romper barrera')
  await count(1)
  await ana.handAction(0, 'Arriba del mazo')
  await expect(ana.hand).toHaveCount(0)
  await ana.deckAction('Agregar barrera')
  await count(2)
  await expect(bob.deck).toHaveAccessibleName('Mazo (38)')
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
  await bob.gameAction('Reiniciar')
  await bob.confirm('Reiniciar')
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
