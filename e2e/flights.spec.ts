import { expect, test, type Locator } from '@playwright/test'
import { centerOf, Player, type Point } from './support/player.ts'

/** Cards that enter a hand fly there, on everyone's screen. */
let ana: Player
let bob: Player

interface Flight {
  face: string
  start: Point
  end: Point
}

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

/** Flights last half a second, so record them instead of trying to catch one. */
async function recordFlights(player: Player) {
  await player.page.evaluate(`
    window.flights_ = []
    window.observer_?.disconnect()
    window.observer_ = new MutationObserver((records) => {
      for (const el of records.flatMap((r) => [...r.addedNodes])) {
        if (!el.matches?.('.card-flight')) continue
        const [animation] = el.getAnimations()
        const centerAt = (time) => {
          animation.currentTime = time
          const r = el.getBoundingClientRect()
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        }
        const end = centerAt(animation.effect.getComputedTiming().endTime - 0.01)
        window.flights_.push({ face: el.getAttribute('src'), end, start: centerAt(0) })
      }
    })
    window.observer_.observe(document.body, { childList: true })
  `)
}

async function flightsOf(player: Player, count = 1) {
  const read = () => player.page.evaluate<Flight[]>('window.flights_')
  await expect.poll(async () => (await read()).length).toBe(count)
  return read()
}

const near = (a: Point, b: Point, px = 12) => {
  expect(Math.abs(a.x - b.x)).toBeLessThan(px)
  expect(Math.abs(a.y - b.y)).toBeLessThan(px)
}

const pileCards = (pile: Locator) => pile.locator('.pile-cards')

test('a drawn card flies from the deck to my hand, and to my name for others', async () => {
  await recordFlights(ana)
  await recordFlights(bob)
  await ana.deck.click()

  const [mine] = await flightsOf(ana)
  near(mine.start, await centerOf(pileCards(ana.deck)))
  near(mine.end, await centerOf(ana.hand.first()))

  const [seen] = await flightsOf(bob)
  near(seen.start, await centerOf(pileCards(bob.deck)))
  near(seen.end, await centerOf(bob.seat(ana)))
  expect(seen.face).toContain('back')

  // Nothing is left behind.
  await expect(ana.page.locator('.card-flight')).toHaveCount(0)
  await expect(bob.page.locator('.card-flight')).toHaveCount(0)
})

test('a new barrier flies face down from the deck to the padlock of its owner', async () => {
  for (const player of [ana, bob]) await recordFlights(player)
  await ana.deckAction('Agregar barrera')
  for (const player of [ana, bob]) {
    const [flight] = await flightsOf(player)
    near(flight.start, await centerOf(pileCards(player.deck)))
    near(flight.end, await centerOf(player.barriersOf(ana).locator('img')))
    expect(flight.face).toContain('back')
  }
})

test('starting a game sends one card per player and round', async () => {
  await recordFlights(bob)
  await ana.start()
  await flightsOf(bob, 6)
})

test('taking a table card flies from where it lay', async () => {
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(1)
  await ana.handAction(0, 'Jugar boca arriba')
  await expect(bob.tableCards).toHaveCount(1)
  const from = await centerOf(bob.tableCards.first())

  await recordFlights(bob)
  await ana.tableAction(ana.tableCards.first(), 'A mi mano')
  const [seen] = await flightsOf(bob)
  near(seen.start, from)
  near(seen.end, await centerOf(bob.seat(ana)))
  expect(seen.face).not.toContain('back')
})

test('a card taken from the discard pile flies face up for me, and face down for the others', async () => {
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(1)
  await ana.handAction(0, 'Descartar')
  await expect(ana.discardPile).toHaveAccessibleName('Descarte (1)')
  await ana.discardPile.click()

  await recordFlights(ana)
  await recordFlights(bob)
  await ana.searchCards.first().click()
  await ana.searchDialog.getByRole('button', { name: 'A mi mano' }).click()
  const [mine] = await flightsOf(ana)
  near(mine.start, await centerOf(pileCards(ana.discardPile)))
  expect(mine.face).not.toContain('back')
  const [seen] = await flightsOf(bob)
  near(seen.start, await centerOf(pileCards(bob.discardPile)))
  near(seen.end, await centerOf(bob.seat(ana)))
  expect(seen.face).toContain('back')
})

for (const [action, isFaceUp] of [['Jugar boca arriba', true], ['Jugar boca abajo', false]] as const) {
  test(`"${action}" flies from my hand to the table, and from my name for others`, async () => {
    await ana.draw(2)
    await expect(ana.hand).toHaveCount(2)
    const from = await centerOf(ana.hand.first())
    await recordFlights(ana)
    await recordFlights(bob)
    await ana.handAction(0, action)

    const [mine] = await flightsOf(ana)
    near(mine.start, from)
    near(mine.end, await centerOf(ana.tableCards))
    const [seen] = await flightsOf(bob)
    near(seen.start, await centerOf(bob.seat(ana)))
    near(seen.end, await centerOf(bob.tableCards))
    for (const { face } of [mine, seen]) expect(face.includes('back')).toBe(!isFaceUp)
  })
}

test('discarding flies to the discard pile, from my hand and from the table', async () => {
  await ana.draw(2)
  await expect(ana.hand).toHaveCount(2)
  await ana.handAction(0, 'Jugar boca abajo')
  await expect(bob.tableCards).toHaveCount(1)
  const [onAnas, onBobs] = [await centerOf(ana.tableCards), await centerOf(bob.tableCards)]
  const inHand = await centerOf(ana.hand)

  await recordFlights(ana)
  await recordFlights(bob)
  await ana.handAction(0, 'Descartar')
  const [mine] = await flightsOf(ana)
  near(mine.start, inHand)
  near(mine.end, await centerOf(pileCards(ana.discardPile)))
  const [seen] = await flightsOf(bob)
  near(seen.start, await centerOf(bob.seat(ana)))
  near(seen.end, await centerOf(pileCards(bob.discardPile)))

  await ana.tableAction(ana.tableCards, 'Descartar')
  near((await flightsOf(ana, 2))[1].start, onAnas)
  near((await flightsOf(bob, 2))[1].start, onBobs)
  await expect(ana.page.locator('.card-flight')).toHaveCount(0)
})

test('a card I drag does not fly on my screen, only for the others', async () => {
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(1)
  await recordFlights(ana)
  await recordFlights(bob)
  await ana.drag(ana.hand, await ana.tablePoint(0.5, 0.3))
  await flightsOf(bob, 1)
  await expect(ana.tableCards).toHaveCount(1)
  await flightsOf(ana, 0)
})

test('nothing flies for people who prefer reduced motion', async () => {
  await ana.page.emulateMedia({ reducedMotion: 'reduce' })
  await recordFlights(ana)
  await ana.deck.click()
  await expect(ana.hand).toHaveCount(1)
  await flightsOf(ana, 0)
})

test('a card kept from a shown hand flies from one player to the other', async () => {
  await ana.draw(1)
  await expect(ana.hand).toHaveCount(1)
  await ana.showHand(bob)
  await recordFlights(ana)
  await recordFlights(bob)
  await bob.searchCards.first().click()
  await bob.searchDialog.getByRole('button', { name: 'Quedármela' }).click()

  const [taken] = await flightsOf(bob)
  near(taken.start, await centerOf(bob.seat(ana)))
  near(taken.end, await centerOf(bob.hand.first()))
  // Ana sees which one she lost.
  const [lost] = await flightsOf(ana)
  near(lost.end, await centerOf(ana.seat(bob)))
  expect(lost.face).not.toContain('back')
})

test('an orb flies from the supply to who asks for it, on every screen, and back when discarded', async () => {
  await recordFlights(ana)
  await recordFlights(bob)
  await ana.supply('orbe').click()
  for (const viewer of [ana, bob]) {
    const [orb] = await flightsOf(viewer)
    expect(orb.face).toContain('orb')
    near(orb.start, await centerOf(viewer.supply('orbe')))
    near(orb.end, await centerOf(viewer.tokensOf(ana)), 40) // the orbs are the first half of it
  }

  await recordFlights(bob)
  await ana.tokenAction('Descartar 1 orbe')
  const [back] = await flightsOf(bob)
  near(back.end, await centerOf(bob.supply('orbe')))
})
