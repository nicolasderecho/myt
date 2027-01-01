import { expect, test } from '@playwright/test'
import { Player } from './support/player.ts'

const chatButton = (player: Player) => player.page.getByRole('button', { name: /^Chat/ })
const chat = (player: Player) => player.page.getByRole('dialog', { name: 'Chat' })
const messages = (player: Player) => chat(player).getByRole('listitem')

async function say(player: Player, text: string) {
  await chat(player).getByRole('textbox', { name: 'Mensaje' }).fill(text)
  await player.page.keyboard.press('Enter')
}

test('Ana and Bob talk, and it is still there after a reload', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  const bob = await Player.create(browser, testInfo, 'Bob')
  await bob.joinGame(ana)

  await chatButton(ana).click()
  await say(ana, '¿me pasás una gema?')
  await expect(messages(ana)).toHaveText([new RegExp(`^\\d\\d:\\d\\d ${ana.name}: ¿me pasás una gema\\?$`)])
  await expect(bob.page.getByRole('status', { name: 'Mensajes nuevos' })).toContainText('¿me pasás una gema?')
  await expect(chatButton(bob)).toHaveAccessibleName('Chat (1 sin leer)')

  await chatButton(bob).click()
  expect(await chat(bob).getByRole('button', { name: 'Enviar' }).evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0)
  await say(bob, 'dale')
  await expect(messages(ana)).toHaveCount(2)
  await expect(ana.deck).toHaveAccessibleName('Mazo (40)') // the game goes on as it was

  await ana.page.reload()
  await expect(chatButton(ana)).toHaveAccessibleName('Chat')
  await chatButton(ana).click()
  await expect(messages(ana)).toHaveText([/gema/, /dale/])
  await ana.close()
  await bob.close()
})

test('the newest message is always in view, and the box to write too', async ({ browser }, testInfo) => {
  const ana = await Player.create(browser, testInfo, 'Ana')
  await ana.hostGame()
  await chatButton(ana).click()
  for (let i = 1; i <= 5; i++) {
    await say(ana, `${i} ${'largo '.repeat(30)}`.trim())
    await expect(messages(ana)).toHaveCount(i)
    await expect(messages(ana).last()).toBeInViewport()
  }
  await expect(messages(ana).first()).not.toBeInViewport()

  // Too many in a row: it is kept, to send it later.
  await say(ana, 'uno más')
  await expect(chat(ana).getByRole('alert')).toBeVisible()
  await expect(chat(ana).getByRole('textbox')).toHaveValue('uno más')
  await expect(chat(ana).getByRole('textbox')).toBeInViewport({ ratio: 1 })
  await ana.close()
})
