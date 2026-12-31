import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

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
