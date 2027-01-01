import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

/** It lasts half a second, so record it instead of trying to catch it. */
const record = (player: Player) =>
  player.page.evaluate(`
    window.shuffles_ = []
    new MutationObserver((records) => {
      for (const el of records.flatMap((r) => [...r.addedNodes])) {
        if (!el.matches?.('.shuffle')) continue
        const piles = document.querySelector('.piles')
        const cards = [...el.children].map((card) => {
          const [animation] = card.getAnimations()
          if (!animation) return 0
          // At its furthest: to which side, and without scroll bars on the way.
          animation.pause()
          const { delay, duration } = animation.effect.getComputedTiming()
          animation.currentTime = delay + duration / 2
          const { a, b } = new DOMMatrix(getComputedStyle(card).transform)
          return Math.round(Math.atan2(b, a) * 180 / Math.PI)
        })
        window.shuffles_.push({ cards, scrolls: piles.scrollWidth > piles.clientWidth })
        for (const card of el.children) card.getAnimations()[0]?.play()
      }
    }).observe(document.body, { childList: true, subtree: true })
  `)
const recorded = (player: Player) => player.page.evaluate<{ cards: number[]; scrolls: boolean }[]>('window.shuffles_')

test('everybody sees the deck being shuffled, with cards to both sides', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)
  for (const player of [ana, bob]) await record(player)

  await ana.deckAction('Barajar')
  for (const player of [ana, bob]) {
    await expect.poll(async () => (await recorded(player)).length).toBe(1)
    const [{ cards, scrolls }] = await recorded(player)
    expect(cards.some((degrees) => degrees > 0)).toBe(true)
    expect(cards.some((degrees) => degrees < 0)).toBe(true)
    expect(scrolls).toBe(false)
    await expect(player.page.locator('.shuffle')).toHaveCount(0) // it ends
  }

  // It is never in the way, and doesn't come back with a reload.
  await ana.deckAction('Barajar')
  await ana.deck.click()
  await expect(ana.hand).toHaveCount(1)
  await ana.page.reload()
  await expect(ana.hand).toHaveCount(1)
  await expect(ana.page.locator('.shuffle')).toHaveCount(0)
  await ana.close()
  await bob.close()
})

test('with reduced motion nothing moves', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.page.emulateMedia({ reducedMotion: 'reduce' })
  await ana.hostGame()
  await ana.deckAction('Barajar')
  await expect(ana.page.getByRole('button', { name: 'Deshacer «Barajar»' })).toBeVisible() // it was done
  await expect(ana.page.locator('.shuffle')).toBeHidden()
  await ana.close()
})
