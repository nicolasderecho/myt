/**
 * Page Object for one player. Specs talk in user terms ("ana.start()") and
 * this class owns the selectors, so a UI change is fixed in one place.
 *
 * Each Player gets its own BrowserContext = its own localStorage = its own
 * identity, exactly like two different people on two devices.
 */
import { expect, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test'

export interface Point {
  x: number
  y: number
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error(`not visible: ${locator}`)
  return box
}

export async function centerOf(locator: Locator): Promise<Point> {
  const box = await boxOf(locator)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Like centerOf, but ignores a label under the card (the piles have one). */
async function cardCenterOf(locator: Locator): Promise<Point> {
  const box = await boxOf(locator)
  return { x: box.x + box.width / 2, y: box.y + (box.width * 977) / 677 / 2 }
}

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
  static async create(
    browser: Browser,
    testInfo: TestInfo,
    baseName: string,
    { lagMs = 0, showPlayers = true as boolean | null } = {},
  ): Promise<Player> {
    const name = `${baseName} ${testInfo.workerIndex}${Math.random().toString(36).slice(2, 6)}`
    const project = testInfo.project.use
    const context = await browser.newContext({ ...project })
    // Seed the identity the app would otherwise generate randomly.
    await context.addInitScript((identity) => {
      localStorage.setItem('myt.identity', JSON.stringify(identity))
    }, { id: crypto.randomUUID(), name })
    // Most specs look at the row of players, which phones hide at first. null: as in a new browser.
    if (showPlayers !== null) {
      await context.addInitScript(
        // Only the first time, so a choice made during the test survives a reload.
        (shown) => localStorage.getItem('myt.showPlayers') ?? localStorage.setItem('myt.showPlayers', shown),
        String(showPlayers),
      )
    }
    if (lagMs > 0) {
      // Simulate a slow connection: everything the server says arrives late.
      await context.routeWebSocket(/\/api\/rooms\//, (ws) => {
        const server = ws.connectToServer()
        ws.onMessage((message) => server.send(message))
        server.onMessage((message) => setTimeout(() => ws.send(message), lagMs))
      })
    }
    const page = await context.newPage()
    await page.goto('/')
    return new Player(name, context, page)
  }

  get roomName() {
    return `Mesa de ${this.name}`
  }

  // ---------- Lobby ----------
  async hostGame({ roomName = '', isPrivate = false, game = 'Juego base' } = {}) {
    await this.page.getByRole('button', { name: 'Crear partida' }).click()
    const dialog = this.page.getByRole('dialog', { name: 'Crear partida' })
    if (roomName) await dialog.getByRole('textbox', { name: 'Nombre de la mesa' }).fill(roomName)
    await dialog.getByRole('radio', { name: game }).check()
    if (isPrivate) await dialog.getByRole('checkbox', { name: 'Mesa privada' }).check()
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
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

  /** A player's corner of the table. */
  area(player: Player) {
    return this.table.getByRole('group', { name: `Zona de ${player.name}` })
  }

  get deck() {
    return this.page.getByRole('button', { name: /^Mazo \(\d+\)$/ })
  }

  get discardPile() {
    return this.page.getByRole('button', { name: /^Descarte \(\d+\)$/ })
  }

  /** ☰ → an action for the whole game. */
  async gameAction(action: string) {
    await this.page.getByRole('button', { name: 'Menú', exact: true }).click()
    await this.page.getByRole('menuitem', { name: action }).click()
  }

  /** "Are you sure?" */
  get question() {
    return this.page.getByRole('alertdialog')
  }

  async confirm(button: string) {
    await this.question.getByRole('button', { name: button, exact: true }).click()
  }

  /** 3 cards to each player, and 2 barriers. */
  async start({ first, direction }: { first?: Player; direction?: 'Horario' | 'Antihorario' } = {}) {
    await this.gameAction('Iniciar partida')
    const dialog = this.page.getByRole('dialog', { name: 'Iniciar partida' })
    if (first) await dialog.getByRole('radio', { name: first.name }).check()
    if (direction) await dialog.getByRole('radio', { name: direction, exact: true }).check()
    await dialog.getByRole('button', { name: 'Iniciar', exact: true }).click()
  }

  async draw(count: number) {
    for (let i = 0; i < count; i++) await this.deck.click()
  }

  /** Selects the n-th card in my hand and clicks an action (e.g. "Jugar boca abajo"). */
  async handAction(index: number, action: string) {
    await this.hand.nth(index).click()
    await this.page.getByRole('toolbar').getByRole('button', { name: action }).click()
  }

  /** The same for an action that doesn't fit in the bar on phones: there it is behind ⋯. */
  async moreHandAction(index: number, action: string) {
    await this.hand.nth(index).click()
    const bar = this.page.getByRole('toolbar')
    const more = bar.getByRole('button', { name: 'Más acciones' })
    if (await more.isVisible()) {
      await more.click()
      await this.page.getByRole('menuitem', { name: action }).click()
    } else {
      await bar.getByRole('button', { name: action }).click()
    }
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

  /** Right-click a pile → "Buscar". */
  async search(pile: Locator) {
    await pile.click({ button: 'right' })
    await this.page.getByRole('menuitem', { name: 'Buscar' }).click()
    await expect(this.searchDialog).toBeVisible()
  }

  get searchDialog() {
    return this.page.getByRole('dialog')
  }

  get searchCards() {
    return this.searchDialog.getByRole('listitem').getByRole('button')
  }

  /** Selects a card by name in the open search dialog and clicks an action. */
  async searchAction(card: string, action: string) {
    await this.searchDialog.getByRole('button', { name: card }).first().click()
    await this.searchDialog.getByRole('button', { name: action }).click()
  }

  /** The ⋯ of the deck → an action. */
  async deckAction(action: string) {
    await this.page.getByRole('button', { name: 'Opciones del mazo' }).click()
    await this.page.getByRole('menuitem', { name: action }).click()
  }

  // ---------- Looking at the first cards of the deck ----------
  /** Right-click the deck → "Ver las primeras…" → how many. */
  async peek(count: number) {
    await this.deck.click({ button: 'right' })
    await this.page.getByRole('menuitem', { name: 'Ver las primeras…' }).click()
    await this.searchDialog.getByLabel('¿Cuántas cartas?').fill(String(count))
    await this.searchDialog.getByRole('button', { name: 'Ver', exact: true }).click()
    await expect(this.peekCards).toHaveCount(count)
  }

  get peekCards() {
    return this.searchDialog.getByRole('listitem').getByRole('button')
  }

  get peekRest() {
    return this.searchDialog.getByRole('listitem').filter({ hasText: 'Resto del mazo' })
  }

  peekNames() {
    return this.peekCards.getByRole('img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('alt')))
  }

  /** The whole row, left to right: card names, and 'rest' for the rest of the deck. */
  async peekRow() {
    const items = await this.searchDialog.getByRole('listitem').all()
    return Promise.all(
      items.map(async (li) => {
        const img = li.getByRole('button').getByRole('img')
        return (await img.count()) ? img.getAttribute('alt') : 'rest'
      }),
    )
  }

  // ---------- Showing my hand ----------
  /** "Mostrar" → who → deselect the cards to leave out (by position) → confirm. */
  async showHand(to: Player, { leaveOut = [] as number[] } = {}) {
    await this.page.getByRole('button', { name: 'Mostrar', exact: true }).click()
    await this.searchDialog.getByRole('radio', { name: to.name }).check()
    for (const i of leaveOut) await this.searchCards.nth(i).click()
    await this.searchDialog.getByRole('button', { name: /^Mostrar \d/ }).click()
    await expect(this.searchDialog).toHaveCount(0)
  }

  /** What a player's corner says about their cards, which others see instead of the row of players. */
  handSizeOf(player: Player) {
    const name = player === this ? 'Mis cartas en la mano' : `Cartas en la mano de ${player.name}`
    return this.page.getByRole('img', { name: new RegExp(`^${name}: `) })
  }

  barriersOf(player: Player) {
    const name = player === this ? 'Mis barreras' : `Barreras de ${player.name}`
    return this.page.getByRole('img', { name: new RegExp(`^${name}: `) })
  }

  // ---------- Orbs and gems ----------
  supply(token: 'orbe' | 'gema') {
    return this.page.getByRole('button', { name: `Pedir ${token}` })
  }

  /** The counts in someone's corner. Mine are a button that opens a menu. */
  tokensOf(player: Player) {
    return player === this
      ? this.page.getByRole('button', { name: /^Mis orbes y gemas/ })
      : this.page.getByRole('img', { name: `Orbes y gemas de ${player.name}` })
  }

  async tokenAction(action: string) {
    await this.tokensOf(this).click()
    await this.page.getByRole('menuitem', { name: action }).click()
  }

  // ---------- Dragging ----------
  /** Drags the top of the deck to the table and waits until the card can be used. */
  async dragFromDeck(to: Point) {
    const before = await this.tableCards.count()
    await this.drag(this.deck, to)
    await expect(this.tableCards).toHaveCount(before + 1)
    await this.expectCardsConfirmed()
  }

  /**
   * A card dragged from the deck is an `inert` stand-in until the server says which
   * one it is. Its element is then replaced, so wait before measuring or using it.
   */
  async expectCardsConfirmed() {
    await expect(this.table.locator('[inert]')).toHaveCount(0)
  }

  /** Card names in my hand, in order. */
  handNames() {
    return this.hand.getByRole('img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('alt')))
  }

  /** Search the deck and take these cards, so a test knows its hand. */
  async takeFromDeck(...names: string[]) {
    await this.search(this.deck)
    for (const [i, name] of names.entries()) {
      await this.searchAction(name, 'A mi mano')
      await expect(this.hand).toHaveCount(i + 1)
    }
    await this.searchDialog.getByRole('button', { name: 'Cerrar' }).click()
    await expect(this.searchDialog).toHaveCount(0)
  }

  /** A screen position on my table, from normalized (0..1) coordinates. */
  async tablePoint(x: number, y: number): Promise<Point> {
    const box = await boxOf(this.table)
    return { x: box.x + box.width * x, y: box.y + box.height * y }
  }

  /** Where a card's center is on my table, normalized (0..1). */
  async tablePosition(card: Locator): Promise<Point> {
    const [t, c] = [await boxOf(this.table), await boxOf(card)]
    return { x: (c.x + c.width / 2 - t.x) / t.width, y: (c.y + c.height / 2 - t.y) / t.height }
  }

  /** Drags a card by its center: with the mouse, or a finger on mobile. */
  async drag(from: Locator, to: Point, { holdMs = 350 } = {}) {
    const drag = await this.startDrag(from, to, { holdMs })
    await drag.drop()
  }

  /** Like drag(), but leaves the card in the air until drop(). */
  async startDrag(from: Locator, to: Point, { holdMs = 350 } = {}) {
    const finger = await this.touch(from)
    // On touch, hand cards need a short press first (a swipe scrolls the hand).
    // A real wait is part of the gesture here, not a way to sync with the app.
    if (finger.isTouch) await this.page.waitForTimeout(holdMs)
    await finger.moveTo(to)
    return finger
  }

  /** Puts a finger (or presses the mouse) on a card and leaves it there, still. */
  async touch(card: Locator) {
    let at = await cardCenterOf(card)
    const pointer = await this.pointer()
    await pointer.down(at)
    const moveTo = async (end: Point) => {
      const steps = 12
      const begin = at
      for (let i = 1; i <= steps; i++) {
        await pointer.move({
          x: begin.x + ((end.x - begin.x) * i) / steps,
          y: begin.y + ((end.y - begin.y) * i) / steps,
        })
      }
      at = end
    }
    return { isTouch: pointer.touch, moveTo, drop: () => pointer.up() }
  }

  /** One API over mouse and touch. Playwright has no touch drag, so use CDP. */
  private async pointer() {
    const { mouse } = this.page
    const touch = await this.page.evaluate<boolean>('navigator.maxTouchPoints > 0')
    if (!touch) {
      return {
        touch,
        down: async (p: Point) => {
          await mouse.move(p.x, p.y)
          await mouse.down()
        },
        move: (p: Point) => mouse.move(p.x, p.y),
        up: () => mouse.up(),
      }
    }
    const cdp = await this.context.newCDPSession(this.page)
    const dispatch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    return {
      touch,
      down: async (p: Point) => void (await dispatch('touchStart', [p])),
      move: async (p: Point) => void (await dispatch('touchMove', [p])),
      up: async () => void (await dispatch('touchEnd', [])),
    }
  }

  async close() {
    await this.context.close()
  }
}
