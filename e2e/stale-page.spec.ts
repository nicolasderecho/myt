import { expect, test, type Page } from '@playwright/test'

/**
 * For a moment after a deploy, some visitors get the old page, whose script is gone. The server
 * answers with index.html instead of a 404 (it is a single-page app), so that is faked here.
 */
async function breakScript(page: Page, times = Infinity) {
  let requests = 0
  await page.route('**/src/main.tsx*', (route) =>
    ++requests <= times ? route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }) : route.fallback(),
  )
  return () => requests
}

const lobby = (page: Page) => page.getByRole('button', { name: 'Crear partida' })
const updating = (page: Page) => page.getByText('Actualizando el juego…')
const retry = (page: Page) => page.getByRole('button', { name: 'Reintentar' })

test('if the script is gone, says so and reloads until it works', async ({ page }) => {
  await page.clock.install()
  await breakScript(page, 2)
  await page.goto('/')
  for (let i = 0; i < 2; i++) {
    await expect(updating(page)).toBeVisible()
    await page.clock.runFor(3000)
  }
  await expect(lobby(page)).toBeVisible()
  await expect(updating(page)).toHaveCount(0)
})

test('does not reload forever: after some tries it leaves a button', async ({ page }) => {
  await page.clock.install()
  const requests = await breakScript(page)
  await page.goto('/')
  for (let i = 1; i <= 8; i++) {
    await expect.poll(requests).toBe(i)
    await expect(updating(page)).toBeVisible()
    await page.clock.runFor(3000)
  }
  await expect(retry(page)).toBeVisible()
  await page.clock.runFor(60_000)
  expect(requests()).toBe(9)

  // The button starts again, and by now it works.
  await page.unroute('**/src/main.tsx*')
  await retry(page).click()
  await expect(lobby(page)).toBeVisible()
})

test('keeps the address, so a link to a room still works', async ({ page }) => {
  await page.clock.install()
  await breakScript(page, 1)
  const created = await page.request.post('/api/rooms', { data: { hostName: 'Ana', isPrivate: true } })
  const { id } = (await created.json()) as { id: string }
  await page.goto(`/room/${id}`)
  await expect(updating(page)).toBeVisible()
  await page.clock.runFor(3000)
  await expect(page.getByRole('region', { name: 'Mesa' })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/room/${id}$`))
})
