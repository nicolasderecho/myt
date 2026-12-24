/**
 * Page Object for one player. Specs talk in user terms ("ana.deal(3)") and
 * this class owns the selectors, so a UI change is fixed in one place.
 *
 * Each Player gets its own BrowserContext = its own localStorage = its own
 * identity, exactly like two different people on two devices.
 */
import { expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test'

export class Player {
  readonly name: string
  readonly context: BrowserContext
  readonly page: Page

  private constructor(name: string, context: BrowserContext, page: Page) {
    this.name = name
    this.context = context
    this.page = page
  }

  /**
   * Opens a new player with a fixed, unique name. Names are made unique per
   * test because parallel tests share the same server (and lobby).
   */
  static async create(browser: Browser, testInfo: TestInfo, baseName: string): Promise<Player> {
    const name = `${baseName} ${testInfo.workerIndex}${Math.random().toString(36).slice(2, 6)}`
    const project = testInfo.project.use
    const context = await browser.newContext({ ...project })
    // Seed the identity the app would otherwise generate randomly.
    await context.addInitScript((identity) => {
      localStorage.setItem('myt.identity', JSON.stringify(identity))
    }, { id: crypto.randomUUID(), name })
    const page = await context.newPage()
    await page.goto('/')
    return new Player(name, context, page)
  }

  get roomName() {
    return `Mesa de ${this.name}`
  }

  // ---------- Lobby ----------
  async hostGame() {
    await this.page.getByRole('button', { name: 'Crear partida' }).click()
    await expect(this.page).toHaveURL(/\/room\/[\w-]+$/)
    await expect(this.table).toBeVisible()
  }

  lobbyRoom(roomName: string) {
    return this.page.getByRole('listitem').filter({ hasText: roomName })
  }

  async joinGame(host: Player) {
    await this.lobbyRoom(host.roomName).getByRole('button', { name: 'Unirse' }).click()
    await expect(this.table).toBeVisible()
  }

  // ---------- Table ----------
  get table() {
    return this.page.getByRole('region', { name: 'Mesa' })
  }

  get hand() {
    return this.page.getByRole('region', { name: 'Mi mano' }).getByRole('button')
  }

  /** The chip in the players bar showing someone's name and card count. */
  seat(player: Player) {
    return this.page.getByRole('banner').getByRole('listitem').filter({ hasText: player.name })
  }

  get deck() {
    return this.page.getByRole('button', { name: /^Mazo \(\d+\)$/ })
  }

  get discardPile() {
    return this.page.getByRole('button', { name: /^Descarte \(\d+\)$/ })
  }

  async deal(count: number) {
    await this.page.getByLabel('Cartas por jugador').fill(String(count))
    await this.page.getByRole('button', { name: 'Repartir' }).click()
  }

  async draw(count: number) {
    await this.page.getByLabel('Cartas a robar').fill(String(count))
    await this.page.getByRole('button', { name: 'Robar', exact: true }).click()
  }

  /** Selects the n-th card in my hand and clicks an action (e.g. "Jugar boca abajo"). */
  async handAction(index: number, action: string) {
    await this.hand.nth(index).click()
    await this.page.getByRole('toolbar').getByRole('button', { name: action }).click()
  }

  async tableAction(card: ReturnType<Player['tableCard']>, action: string) {
    await card.click()
    await this.page.getByRole('toolbar').getByRole('button', { name: action }).click()
  }

  /** All cards on the table (each is a button). */
  get tableCards() {
    return this.table.getByRole('button')
  }

  /** A table card by name: its card name, or "Carta boca abajo" when face down. */
  tableCard(name: string | RegExp) {
    return this.table.getByRole('button', { name })
  }

  /** The large Alt+hover preview, if shown. */
  get zoomPreview() {
    return this.page.getByRole('img', { name: /\(ampliada\)$/ })
  }

  async close() {
    await this.context.close()
  }
}
