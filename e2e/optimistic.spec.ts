import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

/** Ana has a slow connection. Her own drags must look instant anyway. */
const lagMs = 700
let ana: Player
let bob: Player

test.beforeEach(async ({ browser }, testInfo) => {
  ana = await Player.create(browser, testInfo, 'Ana', { lagMs })
  await ana.hostGame()
  bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
})

test.afterEach(async () => {
  await ana.close()
  await bob.close()
})

/**
 * Records what the piles, hand and table show on every frame, and returns the
 * distinct states in order. The bug this guards against was: before, dragging,
 * BEFORE again (waiting for the server), after.
 */
async function framesWhile(player: Player, run: () => Promise<void>) {
  await player.page.evaluate(`
    window.frames_ = []
    window.recording_ = true
    const record = () => {
      const count = (region) =>
        document.querySelectorAll('[aria-label="' + region + '"] [aria-pressed]:not([data-dnd-placeholder], [data-dnd-placeholder] *)').length
      const piles = [...document.querySelectorAll('.pile')].map((p) => p.getAttribute('aria-label'))
      const state = document.querySelector('[data-dnd-dragging]')
        ? 'dragging'
        : [...piles, 'Mano ' + count('Mi mano'), 'Mesa ' + count('Mesa')].join(', ')
      if (window.frames_.at(-1) !== state) window.frames_.push(state)
      if (window.recording_) requestAnimationFrame(record)
    }
    record()
  `)
  await run()
  await player.page.waitForTimeout(lagMs + 300) // long enough for the server's answer to land
  return player.page.evaluate<string[]>('window.recording_ = false, window.frames_')
}

test('each drag shows its result at once and never goes back', async () => {
  await ana.draw(2)
  await expect(ana.hand).toHaveCount(2)
  await ana.handAction(0, 'Descartar')
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (1)')

  const discard = await framesWhile(ana, async () => {
    await ana.drag(ana.discardPile, await ana.tablePoint(0.2, 0.3))
  })
  expect(discard).toEqual([
    'Mazo (38), Descarte (1), Mano 1, Mesa 0',
    'dragging',
    'Mazo (38), Descarte (0), Mano 1, Mesa 1',
  ])

  const deck = await framesWhile(ana, async () => {
    await ana.drag(ana.deck, await ana.tablePoint(0.5, 0.3))
  })
  expect(deck).toEqual([
    'Mazo (38), Descarte (0), Mano 1, Mesa 1',
    'dragging',
    'Mazo (37), Descarte (0), Mano 1, Mesa 2',
  ])

  const hand = await framesWhile(ana, async () => {
    await ana.drag(ana.hand.first(), await ana.tablePoint(0.8, 0.3))
  })
  expect(hand).toEqual([
    'Mazo (37), Descarte (0), Mano 1, Mesa 2',
    'dragging',
    'Mazo (37), Descarte (0), Mano 0, Mesa 3',
  ])
})

test('if the server says no, the card goes back and I am told', async () => {
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(1)
  await ana.handAction(0, 'Descartar')
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (1)')

  // Bob takes the card. Ana doesn't know yet, and drags it.
  await bob.search(bob.discardPile)
  await bob.searchCards.first().click()
  await bob.searchDialog.getByRole('button', { name: 'A mi mano' }).click()
  await expect(bob.hand).toHaveCount(1)
  await ana.drag(ana.discardPile, await ana.tablePoint(0.3, 0.3))

  await expect(ana.page.getByRole('alert')).toBeVisible()
  await expect(ana.tableCards).toHaveCount(0)
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (0)')
  await expect(bob.hand).toHaveCount(1)
})

test('clicking the deck too fast, past its last card, shows a notice that can be closed', async () => {
  // All in one go, before the page knows that the deck is empty.
  await ana.deck.evaluate((deck) => {
    for (let i = 0; i < 42; i++) deck.click()
  })
  const notice = ana.page.getByRole('alert')
  await expect(notice).toContainText('No quedan cartas en el mazo')
  await expect(ana.hand).toHaveCount(40)
  await notice.getByRole('button', { name: 'Cerrar' }).click()
  await expect(notice).toHaveCount(0)
})

test('a key pressed before the server answers does not draw another card', async () => {
  await ana.drag(ana.deck, await ana.tablePoint(0.3, 0.3))
  await ana.page.keyboard.press('Enter')
  await expect(ana.tableCard('Carta boca abajo')).toBeFocused()
  await expect(ana.deck).toHaveAccessibleName('Mazo (39)')
  await expect(ana.hand).toHaveCount(0)
})

test('focus is not stolen if I moved on before the server answered', async () => {
  await ana.drag(ana.deck, await ana.tablePoint(0.3, 0.3))
  const elsewhere = ana.page.getByRole('button', { name: 'Menú', exact: true })
  await elsewhere.focus()
  await expect(ana.table.locator('[inert]')).toHaveCount(0) // the real card is here
  await expect(elsewhere).toBeFocused()
})

test('the keys work as soon as I close the deck search, without waiting for the server', async ({ isMobile }) => {
  test.skip(isMobile, 'phones have no keyboard')
  await ana.dragFromDeck(await ana.tablePoint(0.5, 0.5))
  await ana.search(ana.deck)
  await ana.searchDialog.getByRole('button', { name: 'Cerrar' }).click()
  await ana.tableCards.hover()
  await ana.page.keyboard.press('r')
  await expect(bob.tableCards.locator('.card')).toHaveAttribute('style', /15deg/)
})
