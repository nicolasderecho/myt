# MyT — online card table

A lightweight browser "virtual tabletop" for playing the **MyT** card game with
friends: think a tiny Tabletop Simulator for one deck: the base game (40 cards) or its expansion (50, plus rings). Players join a
room, each has a **private hand**, and there is a **shared table** where cards
can be played face up or face down, moved, flipped, rotated, discarded, etc.

It is a **sandbox**: the app does not enforce the game's rules (action points,
card effects…). Like a real table, players do. It only guarantees that cards
behave physically (each card is in exactly one place, you can't see or touch
other players' hands).

Built to be light: plain DOM + CSS (no game engine, no WebGL), so it runs fine on
old laptops and cheap phones. The whole client is about 140 KB gzipped, and the
card images of a game take about 1-2 MB.

**Address:** <https://myt.openworkshop.workers.dev>

## What you can do (current features)

- **Name**: you get a random one. Click it (✎) to change it, in the lobby or in the top bar during
  a game, or use "Editar nombre" in ☰; it is saved in the browser.
- **Lobby**: create a game, with a name if you want, of the base game or the expansion, or join
  an open one (up to 4 players). A "Mesa privada" is not in the list: only who has its link can enter; "Actualizar" (or coming back to the tab) refreshes the list, at most every 10 s.
- **Deck**: click it to draw a card. Shuffle it with "Barajar", in its ⋯ menu.
- **☰ menu**: "Iniciar partida" asks who plays first and in which direction, gathers and shuffles all cards, deals 3 to every connected player and sets 2 more
  aside as their barriers (the padlock in their corner), "Compartir" gives you the link of the room, to copy it or to send it with
  the phone's share menu (WhatsApp…), "Opciones"
  shows or hides the top bar with the players (hidden at first on phones) and changes the background of your table, both remembered by the browser, "Ayuda" lists
  the keyboard shortcuts and touch gestures, "Reiniciar" gathers and reshuffles all cards, and "Salir" leaves the game.
- **Hand** (private): flip a card (double click, **F** or "Voltear") to drag it onto the
  table face down, without anyone seeing it. Select a card to play it face up or face down, discard it, or
  put it on the top or bottom of the deck.
- **Usar / Consumir**: for when the effect of a card is applied. It goes to the discard pile, as with "Descartar", but everybody reads
  what happened: "Martina consumió Anulador". Objects can be consumed only from the table, face up. The others are used, from the hand or the table.
  The Bomba has "Explotar" instead, on the table.
- **Drag and drop**: drag from the deck (lands face down), the discard pile (face up)
  or your hand (on the side it shows) onto the table; drag within your hand to reorder it. On touch,
  press a hand card briefly before dragging (a swipe scrolls the hand).
- **Areas**: each player has a color and a corner of the table, where "Jugar" puts their
  cards. It says their name, how many cards, barriers, orbs and gems they have, and if they are looking at hidden cards. Yours is always at the bottom of your screen. They are only a guide: any card can be dragged anywhere.
- **Table** (shared): drag cards, double-click to flip, select to flip, rotate,
  take into your hand, discard, or return to the deck. Keyboard: Tab to a card, Enter to select.
  **F** flips the card under the pointer (or the selected one), and **E** / **R** rotate it 15° to the
  left / right (hold to keep turning). On a phone, select the card and use ↺ / ↻ in the ⋯ menu; "Girar" goes to the next right angle. A card
  is straight again once it leaves the table.
- **Closing a menu**: ✕, a click outside, Escape, or the back button on Android (which leaves the room
  only if nothing is open).
- **Discard pile** (public): click to browse it, and choose a card to take into your hand. The others see that you
  took one, but not which.
- **Animations**: a card drawn or taken flies from where it was to your hand, or to the
  player's name if someone else took it, so everybody sees where it came from. Cards played or discarded
  fly the other way, to the table or the discard pile (except the ones you drag yourself).
  When the deck is shuffled, everybody sees its cards move.
- **Pile menu**: right-click a pile (or use its ⋯ button). The deck: draw, look at the first cards,
  search or shuffle. The discard pile: search, or shuffle it into the deck.
- **When the deck runs out**: "Barajar y mandar al mazo" in the discard pile's menu shuffles the
  discarded cards and puts them below any cards left in the deck.
- **Anillo de Energía** (expansion): "Usar poder" asks for up to 3 cards of your hand (red or blue, but not the Bomba). They get the symbol of the instants, and the objects among them can be
  consumed straight from your hand. The others see how many you have, not which ones.
- **Anillo de los Trucos** (expansion): "Copiar un anillo" lists the rings of the others. Your corner shows the copied one, with a small Trucos on
  its edge, and anybody can open it to read it.
- **Chat**: the button below the others, with how many messages you haven't read. A new message also shows for a moment over the table.
  The last 50 are kept, until the room is deleted. Its other tab, "Registro", has the last 50 moves: who did what, and when, without revealing
  hidden cards.
- **Undo**: after "Barajar y mandar al mazo", "Barajar", "Agregar barrera", "Abajo del mazo", "Tomar cerveza" or the power of the Anillo de Energía, the arrow next to the orb and the gem
  undoes that action and tells everybody. It is only for who did it, and until the deck changes again (somebody draws a card, for example).
  The beer can be undone until another game starts, in case somebody had an answer to the last gem.
  The Anillo de Energía, while all the cards you chose are still in your hand, in case they were the wrong ones.
- **Start by hand**: shuffle and draw your cards, then "Agregar barrera" in the deck's menu sets its top card aside as one
  of your barriers, unseen. It also undoes a broken barrier: first send the card to the top of the deck.
- **Look at the first cards**: "Ver las primeras…" in the deck's menu shows you only the top N.
  Drag them into any order, to the top and/or the bottom of the deck. Others see that you are looking.
- **Search**: "Buscar" in that menu lets you see all its
  cards and take, discard or return any of them. The deck is shown in draw
  order (next card first), and the other players see that you are searching it.
- **Show my hand** (Espía, Asaltar): "Mostrar", next to your hand, lets one player see your cards, or only
  the ones you choose. They can keep one ("Quedármela") or just look ("Listo"). The others see that it is
  happening, but not the cards. "Dejar de mostrar" ends it.
- **Orbs and gems**: tap the orb or the gem next to the piles to ask for one. Everyone sees how many each player
  has, in their corner of the table. Tap yours to discard one, to form a gem with 3 orbs, or to break a barrier with 3 gems and get its card.
  In the expansion, "Intercambiar todo con…" swaps all of yours with those of another player (Balanza).
  Without barriers, 3 gems win the game: "Tomar cerveza" tells everybody if they won or lost. Nothing
  happens by itself, so the others have time to respond.
- **Rings** (expansion): starting a game gives 2 random ones to each player. They are public: tap those in any corner to read them, or "Ver anillos" in ☰ to look up any of the 10.
  Under yours, "Usar poder" marks its Ring Power as spent (the icon turns grey for everybody), and you can swap it for another random one or discard it.
  The ring of Posibilidades has a counter (and Trucos, which can copy it): + once per turn, and it lights up on the third, when there is a free card to draw.
  With fewer than 2, a dashed circle in your corner gives you one, also before the game starts.
- **Turns**: a wizard and a yellow border show whose turn it is. "Paso", next to your hand, ends yours. If the
  player is away, anyone can press it. "Asignar turno" in ☰ gives it to anybody and sets the direction, without touching the
  cards: for a game started by hand, or to correct a mistake. It is only a sign: everything can still be done out of turn.
- **Red gems**: an object shows the ones it has printed (its life). Select it to add or remove one with + and −.
  Without any, the gem turns grey and the card stays until someone discards it.
- **Counters**: the Bomba has one in its corner, to count the turns since it was played, and the Cofre (expansion) another for its orbs. Select the card to
  change it with + and −. Nothing explodes by itself.
- **Zoom**: hover a card and hold **Alt** for a large preview (desktop). On touch, hold your finger still on a
  card for half a second; a tap closes it, and moving the finger drags the card instead.
- **Leaving**: "Salir" is for good. It asks first if you have cards, leaves them face down in your area and
  frees your seat. Closing the tab or going back doesn't: you can return to your hand.
- **Absent players**: anyone can remove a player who isn't connected (✕ next to their name). It is as if they
  had left with "Salir".
- **Reconnect**: reloading or losing the connection keeps your seat and hand. In a full room, the seat of
  an absent player without cards can be taken by someone new.

## Quick start

Requirements: Node 24+. **No Cloudflare account is needed for local development.**

```bash
npm install        # also generates Cloudflare types (postinstall)
npm run dev        # http://localhost:5173 (React app + Worker + Durable Objects, all local)
```

To try multiplayer locally, open the URL in two browsers (or one normal + one
private window, since each window needs its own identity in localStorage):
create a game in one, join it from the other.

To play from your phone on the same Wi-Fi: `npm run dev -- --host` and open
`http://<your-computer-ip>:5173`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload; runs the Worker & Durable Objects locally (workerd) |
| `npm run clear-rooms` | Delete all local rooms and their games (stop `npm run dev` first) |
| `npm test` | Run all tests once (Vitest) |
| `npm run test:watch` | Tests in watch mode, which is what you want while doing TDD |
| `npm run test:coverage` | Tests + coverage report (`coverage/`) |
| `npm run test:e2e` | End-to-end tests in real browsers (Playwright, desktop + mobile) |
| `npm run test:e2e:ui` | Same, in Playwright's interactive UI |
| `npm run typecheck` | TypeScript project build (app, node, worker) |
| `npm run lint` | oxlint |
| `npm run build` | Type-check + production build |
| `npm run types` | Regenerate Cloudflare types after editing `cloudflare.config.ts` |
| `npm run tables` | Re-generate `public/tables/*.webp` from the original backgrounds in `tabletop/` (not in git) |
| `npm run cards` | Re-generate `public/cards/*.webp` from the original art in `cartas/`, and the expansion from `tabletop/expansion/` (not in git) |
| `npm run deploy` | Build and deploy to Cloudflare (see [Deploying](#deploying)) |

## Deploying

The game runs on Cloudflare's free plan, at `https://<name>.<subdomain>.workers.dev`: `name` (`myt`)
is in `cloudflare.config.ts`, and the subdomain (`openworkshop`) belongs to the Cloudflare account
(dashboard → Workers & Pages → Subdomain).

```bash
npx cf auth login  # once: approve the access in the browser
npm run deploy     # type-check, build and upload
```

- No `.env` file is needed: the app has no secrets, and `cf` keeps its login outside the project.
- Pushing to GitHub doesn't deploy anything.
- Deploying may disconnect players for a moment. They reconnect by themselves, and rooms are saved.
- A room is deleted after 6 to 7 hours with nobody in it: `EMPTY_ROOM_MS` in `src/shared/lobby.ts`, checked by an hourly cron.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| UI | React 19 + TypeScript, Vite | Standard, fast dev loop; cards are DOM elements animated with CSS transforms |
| Realtime server | Cloudflare Workers + Durable Objects | One stateful, single-threaded instance per room, the authoritative server, free tier, WebSockets with hibernation |
| Validation | Zod | Every network message is validated; types are inferred from the schemas |
| Drag and drop | dnd-kit (`@dnd-kit/react`) | Sortable hand, touch and keyboard support; pinned because it is still 0.x |
| Reconnects | partysocket | Auto-reconnecting WebSocket |
| Tests | Vitest + Testing Library, Playwright | Fast unit and component tests; real-browser multiplayer E2E (see `docs/testing.md`) |

## Project layout

```
cartas/               Original card art (source of truth; not served)
public/tables/        Backgrounds of the table (generated by `npm run tables`)
public/rings/         The rings of the expansion (also by `npm run cards`)
public/cards/         Optimized WebP images actually served (generated by `npm run cards`)
src/shared/           Pure game core, shared by server and client (no I/O). Most tests live here.
  cards.ts            Card catalog + the deck of each game
  game.ts             GameState + applyAction() reducer
  view.ts             viewFor(): per-player projection that hides secret info
  protocol.ts         Zod schemas for client⇄server messages
  predict.ts          Optimistic guess of my view after a drag (must match game.ts)
  rings.ts            The rings of the expansion
  lobby.ts, rng.ts, names.ts, seats.ts
src/app/              React client (pages, components, hooks)
  GameTable.tsx       The game screen; composes Table, Hand, Pile, PileMenu, SearchDialog, PeekDialog
  dnd.ts              Drag and drop: dnd-kit setup + dropAction() (what a drop means)
  useRoom.ts          WebSocket; roomState.ts holds server view + unanswered actions
  useCardZoom.ts, useCardKeys.ts  Alt zoom and the F, E and R keys
  useCardFlights.ts   Cards flying to a hand; takes.ts finds out who took what
worker/               Cloudflare Worker: HTTP router + GameRoom & Lobby Durable Objects
e2e/                  Playwright end-to-end specs (+ support/ page objects)
docs/architecture.md  How it works and why (design decisions)
docs/testing.md       Test strategy, conventions, and how to run each kind
docs/dev-notes.md     Gotchas (new Cloudflare tooling, TS 7…), screenshot recipe, known limitations
AGENTS.md             Working conventions for AI assistants / contributors
```

Read [`docs/architecture.md`](docs/architecture.md) for the design and the
reasoning behind it.

## License

The code is under the [MIT license](LICENSE). The license doesn't cover the card art (`cartas/`,
`public/cards/`) or the game's texts and manual (`knowledge/`), which belong to their authors.
