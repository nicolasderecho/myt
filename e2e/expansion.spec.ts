import { expect, test } from '@playwright/test'
import { Player, centerOf } from './support/player.ts'

test('a room of the expansion has its own deck and art', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await expect(bob.lobbyRoom(ana.roomName)).toContainText('Expansión')
  await bob.joinGame(ana)
  await expect(bob.deck).toHaveAccessibleName('Mazo (50)')

  await ana.takeFromDeck('Cofre')
  await ana.handAction(0, 'Jugar boca arriba')
  const cofre = bob.tableCard('Cofre')
  await expect(cofre).toHaveAccessibleDescription('2 gemas rojas, contador: 0')
  const art = cofre.getByRole('img', { name: 'Cofre' })
  await expect(art).toHaveAttribute('src', '/cards/expansion/cofre.webp')
  await expect(art).toHaveJSProperty('naturalWidth', 400) // it exists: a missing one would be 0

  await ana.tableCard('Cofre').click()
  await ana.page.getByRole('button', { name: 'Sumar al contador' }).click()
  await expect(cofre).toHaveAccessibleDescription('2 gemas rojas, contador: 1')

  // The choice belongs to the room, so it outlives a new game.
  await ana.start()
  await expect(bob.deck).toHaveAccessibleName('Mazo (40)') // 50 - 2 × (3 cards + 2 barriers)
  await ana.close()
  await bob.close()
})

test('each player gets 2 rings, which everybody can read', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.start()

  const mine = ana.page.getByRole('button', { name: /^Mis anillos/ })
  const seenByBob = bob.page.getByRole('button', { name: `Anillos de ${ana.name}` })
  const names = (await mine.getAttribute('aria-label'))!.replace('Mis anillos: ', '')
  await expect(seenByBob).toHaveAccessibleName(`Anillos de ${ana.name}: ${names}`)

  await seenByBob.click()
  const rings = bob.page.getByRole('dialog', { name: `Anillos de ${ana.name}` }).getByRole('img')
  await expect(rings).toHaveCount(2)
  // Without the notes in brackets, such as the counter of Posibilidades.
  for (const name of names.replace(/ \([^)]*\)/g, '').split(' y ')) {
    await expect(bob.page.getByRole('dialog').getByRole('img', { name })).toHaveJSProperty('naturalWidth', 700)
  }
  await bob.page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
  await expect(rings).toHaveCount(0)
  await ana.close()
  await bob.close()
})

test('the base game has no rings', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  await ana.start()
  await expect(ana.hand).toHaveCount(3)
  await expect(ana.page.getByRole('button', { name: /anillos/i })).toHaveCount(0)
  await ana.close()
})

test('using, swapping, discarding and taking a ring', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  const seenByBob = bob.page.getByRole('button', { name: `Anillos de ${ana.name}` })
  const mine = ana.page.getByRole('button', { name: /^Mis anillos/ })
  const place = ana.page.getByRole('button', { name: 'Tomar un anillo al azar' })

  // By hand, without "Iniciar".
  await place.click()
  await expect(mine).toBeVisible()
  await place.click()
  await expect(place).toHaveCount(0)
  await expect(seenByBob).toHaveAccessibleName(/ y /)

  // The rings are random: swap the first one until it has a power. Not Energía, which needs cards in the hand.
  await mine.click()
  const first = ana.page.getByRole('dialog', { name: 'Mis anillos' }).getByRole('listitem').first()
  const use = first.getByRole('button', { name: 'Usar poder' })
  const swap = async () => {
    const before = (await first.getByRole('img').getAttribute('alt'))!
    await first.getByRole('button', { name: 'Cambiar por otro' }).click()
    await ana.confirm('Cambiar')
    await expect(first.getByRole('img')).not.toHaveAccessibleName(before)
  }
  await swap()
  for (let i = 0; i < 30 && !((await use.isVisible()) && (await use.isEnabled())); i++) await swap()
  await use.click()
  await expect(seenByBob).toHaveAccessibleName(/poder usado/)
  await swap()
  await expect(seenByBob).not.toHaveAccessibleName(/poder usado/)

  await first.getByRole('button', { name: 'Descartar' }).click()
  await ana.confirm('Descartar')
  await expect(seenByBob).not.toHaveAccessibleName(/ y /)
  await ana.page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
  await expect(place).toBeVisible()
  await ana.close()
  await bob.close()
})

test('everybody sees the turns that the ring of Posibilidades has counted', async ({ browser }, testInfo) => {
  test.slow() // it may take many swaps to get that ring
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.page.getByRole('button', { name: 'Tomar un anillo al azar' }).click()
  await ana.page.getByRole('button', { name: /^Mis anillos/ }).click()
  const ring = ana.page.getByRole('dialog', { name: 'Mis anillos' }).getByRole('listitem')
  const name = () => ring.getByRole('img').first().getAttribute('alt')
  // With 80 swaps it once didn't come up. With 200 it always does, in practice.
  for (let i = 0; i < 200 && (await name()) !== 'Anillo de Posibilidades'; i++) {
    const before = (await name())!
    await ring.getByRole('button', { name: 'Cambiar por otro' }).click()
    await ana.confirm('Cambiar')
    await expect(ring.getByRole('img').first()).not.toHaveAccessibleName(before)
  }

  const seenByBob = bob.page.getByRole('button', { name: `Anillos de ${ana.name}` })
  await expect(seenByBob).toHaveAccessibleName(/\(contador: 0 de 3\)/)
  for (const count of [1, 2, 3, 1]) {
    await ring.getByRole('button', { name: 'Sumar al contador' }).click()
    await expect(seenByBob).toHaveAccessibleName(new RegExp(`\\(contador: ${count} de 3\\)`))
  }
  await ana.close()
  await bob.close()
})

test('the same buttons of both rings are side by side, whatever else each ring has', async ({ browser, isMobile }, testInfo) => {
  test.skip(isMobile, 'there the rings are one above the other')
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  await ana.start()
  await ana.page.getByRole('button', { name: /^Mis anillos/ }).click()
  const dialog = ana.page.getByRole('dialog', { name: 'Mis anillos' })
  const power = dialog.getByRole('button', { name: 'Usar poder' })
  const counter = dialog.getByRole('button', { name: 'Sumar al contador' })
  // The rings are random: swap the first one until only one of them has a counter, or a power.
  const first = dialog.getByRole('listitem').first()
  const differ = async () => (await counter.count()) === 1 || (await power.count()) === 1
  for (let i = 0; i < 40 && !(await differ()); i++) {
    const before = (await first.getByRole('img').first().getAttribute('alt'))!
    await first.getByRole('button', { name: 'Cambiar por otro' }).click()
    await ana.confirm('Cambiar')
    await expect(first.getByRole('img').first()).not.toHaveAccessibleName(before)
  }
  expect(await differ()).toBe(true)
  for (const name of ['Cambiar por otro', 'Descartar']) {
    const buttons = dialog.getByRole('button', { name })
    const [left, right] = [await centerOf(buttons.nth(0)), await centerOf(buttons.nth(1))]
    expect(right.y).toBeCloseTo(left.y, 0)
  }
  await ana.close()
})

test('any ring can be read from ☰, whoever has it', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  await ana.start()
  await ana.gameAction('Ver anillos')
  const list = ana.page.getByRole('dialog', { name: 'Todos los anillos' })
  await expect(list.getByRole('listitem')).toHaveCount(10)
  await expect(list.getByRole('button', { name: /, mío$/ })).toHaveCount(2)
  await list.getByRole('button', { name: /^Anillo de los Trucos/ }).click()
  const ring = ana.page.getByRole('dialog', { name: 'Anillo de los Trucos' })
  await expect(ring.getByRole('img', { name: 'Anillo de los Trucos' })).toHaveJSProperty('naturalWidth', 700)
  await ana.page.keyboard.press('Escape')
  await expect(list).toBeVisible()
  await ana.page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await ana.close()
})

test('Balanza: Ana swaps all her orbs and gems with Bob', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.supply('orbe').click()
  for (const token of ['orbe', 'orbe', 'gema'] as const) await bob.supply(token).click()
  await expect(ana.tokensOf(bob)).toHaveAccessibleName(/: 2 y 1$/)

  await ana.tokenAction('Intercambiar todo con')
  await ana.page.getByRole('dialog').getByRole('button', { name: 'Intercambiar' }).click()
  for (const viewer of [ana, bob]) {
    await expect(viewer.tokensOf(ana)).toHaveAccessibleName(/: 2 y 1$/)
    await expect(viewer.tokensOf(bob)).toHaveAccessibleName(/: 1 y 0$/)
  }
  await ana.close()
  await bob.close()
})

test('Energía: cards of my hand become instants, and others only know how many', async ({ browser }, testInfo) => {
  test.slow() // it may take many swaps to get that ring
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.takeFromDeck('Gema', 'Escudo')
  await ana.page.getByRole('button', { name: 'Tomar un anillo al azar' }).click()
  await ana.page.getByRole('button', { name: /^Mis anillos/ }).click()
  const ring = ana.page.getByRole('dialog', { name: 'Mis anillos' }).getByRole('listitem')
  const name = () => ring.getByRole('img').first().getAttribute('alt')
  for (let i = 0; i < 200 && (await name()) !== 'Anillo de Energía'; i++) {
    const before = (await name())!
    await ring.getByRole('button', { name: 'Cambiar por otro' }).click()
    await ana.confirm('Cambiar')
    await expect(ring.getByRole('img').first()).not.toHaveAccessibleName(before)
  }

  await ring.getByRole('button', { name: 'Usar poder' }).click()
  const dialog = ana.page.getByRole('dialog', { name: 'Anillo de Energía' })
  await dialog.getByRole('button', { name: 'Escudo' }).click()
  await dialog.getByRole('button', { name: 'Usar poder (1 de 3)' }).click()
  await expect(bob.handSizeOf(ana)).toHaveAccessibleName(/: 2 \(1 instantánea\)$/)

  // The wrong card: undo it and choose again.
  await ana.page.getByRole('button', { name: 'Deshacer «Anillo de Energía»' }).click()
  await expect(bob.handSizeOf(ana)).toHaveAccessibleName(/: 2$/)
  await ana.page.getByRole('button', { name: /^Mis anillos/ }).click()
  await ring.getByRole('button', { name: 'Usar poder' }).click()
  await dialog.getByRole('button', { name: 'Gema' }).click()
  await dialog.getByRole('button', { name: 'Usar poder (1 de 3)' }).click()
  await expect(bob.handSizeOf(ana)).toHaveAccessibleName(/: 2 \(1 instantánea\)$/)

  await ana.hand.filter({ has: ana.page.getByRole('img', { name: '(instantánea)' }) }).click()
  await ana.barAction('Consumir')
  await expect(bob.page.getByRole('status', { name: 'Movimientos' })).toContainText(`${ana.name} consumió Gema como instantánea`)
  await expect(bob.handSizeOf(ana)).toHaveAccessibleName(/: 1$/)
  await expect(bob.discardPile).toHaveAccessibleName('Descarte (1)')
  await ana.close()
  await bob.close()
})

test('Trucos: everybody sees which ring it copies', async ({ browser }, testInfo) => {
  test.slow() // it may take many swaps to get that ring
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame({ game: 'Expansión' })
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  await ana.page.getByRole('button', { name: 'Tomar un anillo al azar' }).click()
  await ana.page.getByRole('button', { name: /^Mis anillos/ }).click()
  const ring = ana.page.getByRole('dialog', { name: 'Mis anillos' }).getByRole('listitem')
  const name = () => ring.getByRole('img').first().getAttribute('alt')
  for (let i = 0; i < 200 && (await name()) !== 'Anillo de los Trucos'; i++) {
    const before = (await name())!
    await ring.getByRole('button', { name: 'Cambiar por otro' }).click()
    await ana.confirm('Cambiar')
    await expect(ring.getByRole('img').first()).not.toHaveAccessibleName(before)
  }
  await expect(ring.getByRole('button', { name: 'Copiar un anillo' })).toBeDisabled() // Bob has none
  await bob.page.getByRole('button', { name: 'Tomar un anillo al azar' }).click()

  await ring.getByRole('button', { name: 'Copiar un anillo' }).click()
  await ana.page.getByRole('button', { name: new RegExp(`, de ${bob.name}$`) }).click()
  const seenByBob = bob.page.getByRole('button', { name: `Anillos de ${ana.name}` })
  await expect(seenByBob).toHaveAccessibleName(/Anillo de los Trucos \(copia el Anillo de /)
  await seenByBob.click()
  await bob.page.getByRole('button', { name: /^Copia el Anillo/ }).click()
  await expect(bob.page.getByRole('dialog', { name: /^Anillo de / }).getByRole('img')).toHaveJSProperty('naturalWidth', 700)
  await ana.close()
  await bob.close()
})
