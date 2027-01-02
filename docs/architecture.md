# Architecture

## Big picture

```
 Browser (React)                    Cloudflare (or local workerd in `npm run dev`)
┌──────────────────┐  HTTP /api/rooms   ┌──────────────┐  RPC   ┌───────────────────┐
│ LobbyPage        │ ─────────────────▶ │  Worker      │ ─────▶ │ Lobby DO (1 total)│
│                  │                    │  (router)    │        └───────────────────┘
│ RoomPage         │  WebSocket         │              │  fetch ┌───────────────────┐
│  └ GameTable     │ ◀════════════════▶ │              │ ─────▶ │ GameRoom DO       │
└──────────────────┘   actions ▶        └──────────────┘        │ (1 per room)      │
                       ◀ my view                                │  GameState (truth)│
                                                                └───────────────────┘
```

1. The landing page lists rooms (`GET /api/rooms`, see §23) and can
   create one (`POST /api/rooms`).
2. Entering `/room/:id` opens a WebSocket to `/api/rooms/:id/ws`. The Worker
   forwards it to the **GameRoom Durable Object** with that name.
3. The client sends **actions** (intents like `{type:'flip', cardId}`). The room
   validates them, applies them to the state, persists it, and sends **each
   socket its own view** of the new state.

## Key decisions (and why)

### 1. Authoritative server + per-player views (hidden information)
A card game has secrets: your hand, the deck order, face-down cards. If every
client received the full state, anyone could read opponents' hands in DevTools.
So the server keeps the full `GameState`, and `viewFor(state, playerId)`
(`src/shared/view.ts`) produces what one player may see: their own hand, only
**counts** for other hands and the deck, and no `kind` for face-down table
cards. Card ids are randomly assigned at game creation, so an id doesn't
reveal the card.

*Known limitation:* ids are stable for the whole game, so once a card has been
seen face up, it can be recognized later by its id when face down (in DevTools; the UI
doesn't show it). Searching the deck reveals many ids at once. Fine among
friends. The fix would be re-assigning ids when a card enters a hidden zone.

### 2. Functional core, imperative shell
All game logic is **pure** in `src/shared/`: `applyAction(state, actor, action, rng)`
returns a new state or an error, with no I/O, clocks or `Math.random`. The
Durable Object (`worker/game-room.ts`) is a thin shell that does the I/O
(sockets, storage, lobby updates). This is what makes TDD cheap: the important
behavior is tested with plain function calls in milliseconds.

### 3. Injected randomness
Shuffling takes an `Rng` parameter. Production uses a crypto-seeded generator,
and tests use `createRng(seed)`, so shuffles are reproducible and testable.

### 4. Sandbox, not a rules engine
Like Tabletop Simulator, the server enforces *physical* consistency only
(a card is in exactly one zone; you can't take cards from another player's
hand). Card effects are applied by the players. This keeps the first version
small, and rules can be layered on later as extra validation in `applyAction`.

### 5. Validate everything from the network (Zod)
`src/shared/protocol.ts` defines Zod schemas for client messages. TypeScript
types are **inferred** from them (one source of truth), and the server rejects
anything that doesn't parse. `join`/`leave` are *system* actions that clients
cannot send; the server issues them when sockets connect and disconnect.

### 6. Normalized table coordinates
Card positions are stored as `x, y ∈ [0, 1]` relative to the table, not
pixels, so a phone and a 4K monitor show the same layout.

### 7. DOM + CSS instead of a game engine
40 cards don't need WebGL. Cards are `<img>` elements. Moving uses
`left/top`, flipping uses a CSS 3D `rotateY` with `backface-visibility`, and
dragging uses Pointer Events (mouse, touch and pen with one API). It's cheap,
accessible (real buttons, alt text, so Testing Library can query it), and
works on low-end devices. (Dragging was later moved to dnd-kit, see §14.)

### 8. Durable Objects with WebSocket Hibernation
A Durable Object is a single-threaded, named instance: all players of a room
reach the same one, so actions are naturally serialized (no race
conditions). Hibernation (`ctx.acceptWebSocket`) lets Cloudflare evict an idle
room from memory while keeping sockets open. For that reason, the state is
saved to storage after every change and restored in the constructor, and
per-socket data (`playerId`) lives in socket *attachments*.

### 9. Identity without accounts
`src/app/identity.ts` stores `{id, name}` in localStorage: a random id and a
random themed name ("Mago Veloz"). Reloading or reconnecting keeps your seat
and hand, because the server keys hands by player id and `leave` only marks a
player as disconnected.

### 10. Dependency injection for testability (client)
Components receive their dependencies as props. `LobbyPage` gets a
`LobbyApi` (tests pass a fake), and `GameTable` gets `view` + `send`
(tests assert on the actions sent). The only network-bound pieces are
`useRoom` (WebSocket) and `api.ts` (fetch), and they are kept thin.

### 11. Alt + hover zoom without leaking secrets
`useCardZoom` combines two independent states, "Alt is held" (window key
events) and "which card is under the pointer" (one delegated `pointerover`
on the game root), so the order doesn't matter. Every card renders
`data-zoom-face`: its kind, or `back` when face down, so zooming a hidden card
shows only its back (the client doesn't even know its kind). The hook remembers the
hovered *element* and re-reads that attribute after each render, because a card can
flip under a still pointer without any pointer event. `blur` resets Alt because Alt+Tab
swallows the keyup. The preview loads a separate 800 px image
(`public/cards/large/`) only on demand, keeping the normal deck light.

### 12. Card images are cropped
The source art includes a black print bleed. `scripts/optimize-cards.mjs`
crops it (a fixed proportion, identical for every card), so the on-screen ratio is
677:977 (`--card-ratio`).

### 13. Searching the deck is server state
The discard pile is public, so searching it only opens a dialog. The deck is
secret, so the client has to ask: `searchDeck {open: true}` sets
`searchingDeck` on the player, and from then on `viewFor()` includes
`deckSearch` for that player only. The dialog is shown *because* `deckSearch` is in
the view, so it stays live and needs no extra message type. Closing it (or
disconnecting) clears the flag. Consequences worth knowing:
- `deckSearch` is in **draw order** (next card first), like fanning out a real
  deck. So the searcher learns the upcoming draws. The app doesn't reshuffle
  afterwards: players press "Barajar" if their game calls for it.
- `takeCard()` accepts deck cards only from a player who is searching.
  Otherwise a client could pull hidden cards by guessing ids.
- The flag is public (`PlayerSummary.searchingDeck`): like at a real table,
  everyone sees who is going through the deck.

The dialog is a native `<dialog>`. It lives in the browser's *top layer*, above any
`z-index`, so the zoom preview is rendered inside it while it is open.

### 14. Drag and drop with dnd-kit
Finding where a card lands is easy by hand, but a sortable hand (cards sliding aside,
auto-scroll, swipe vs. drag on touch, keyboard) is not, so we use
`@dnd-kit/react` for every drag instead of keeping two systems. It adds about
40 KB gzipped. `@dnd-kit/core` is the older, no longer released generation.
- **Gesture → meaning is a pure function.** `dropAction()` in `src/app/dnd.ts` maps
  "what was dragged, where it landed" to an action. It is unit-tested; the
  gestures are covered in `e2e/drag.spec.ts`.
- **Cards keep the side they show**: deck → face down, discard → face up, hand → as I
  turned it. Which hand cards are face down is local UI state in `GameTable`:
  others only see my card count, so the server learns the side when I play the card.
  A reload turns them face up again.
- **`playFromDeck` has no card id.** The client doesn't know the top card, so
  the server picks it, and it stays secret until someone flips it.
- **`moveInHand {cardId, index}`** sends one move, not the whole new order, so it
  can't conflict with a card dealt to me at the same moment.

### 15. Optimistic updates for drags
Without them, a dropped card goes back to where it came from for one round trip and
then jumps to the table. So the client shows the expected result at once, and
the server still decides (`src/app/roomState.ts`):

```
what I see = last server view + my unanswered actions, replayed by predict()
```

- Each action carries a `seq`. The server answers the sender with `ack: seq`, on
  success (`state`) and on failure (`error`). Other players' updates carry no ack.
- An answered action is removed from `pending`. That is both the confirmation and the
  **rollback**: if it was rejected, the server view without it is the truth.
- `predict()` (`src/shared/predict.ts`) works on the `PlayerView`, as that is all the
  client has. Its tests check that the guess equals what the server really sends.
- Only drags, rotating (§21), changing red gems (§35) and counters (§37), returning cards (§18), closing the deck search and ending a showing (§33) are predicted. Some results can't be known here (a shuffle, the face of
  a hidden card), and buttons don't look broken when they wait a moment.
- A card dragged from the deck gets a stand-in id and is `inert` until the real
  one arrives, since the server wouldn't recognize it.
- On reconnect, `pending` is dropped: those messages may have been lost.

### 16. Focus follows a dropped card
A mouse press focuses the pile it starts on, so after dragging from the deck, Enter
used to draw another card. Now the card that lands on the table takes the focus (it
is not *selected*: the action bar would cover the table). A card from the deck must
first get its real id, so until then nothing is focused, and if the player focuses
something else meanwhile we leave it alone.

### 17. Cards fly to and from hands
When a card enters a hand it flies there from the deck, the discard pile or its place on
the table: to my hand, or to the player's name in the top bar. So everybody sees who took a
card and from where.
- **The client works it out by comparing views.** The server sends one view per action, so
  the difference between two of them says who gained cards and which place lost
  them (`cardsTaken()` in `src/app/takes.ts`, pure). No event had to be added to the
  protocol, and nothing can leak: the view is all it uses. A card from the deck always
  flies face down, even mine.
- **A card taken from the discard pile flies face down for the others**, as Libros says that it needn't be shown.
  Accepted: the pile is public, so whoever compares it before and after can work out which one it was.
- If the `version` jumps (updates missed while reconnecting, or two rendered at once)
  nothing flies. The state on screen is still right.
- `useCardFlights` moves a throwaway `<img>` with the Web Animations API, outside
  React, as nothing depends on it. The image is a *popover*, to be in the top layer
  above the search dialog. The real card is in my hand from the start, but transparent
  until the flight lands.
- Flight time grows with distance (`flightMs()`, 200 to 330 ms). With a fixed time, a card
  taken from nearby looked slower than one from the deck. Distance is relative to the
  screen's diagonal, so phones and large monitors feel alike.
- With `prefers-reduced-motion` nothing flies.
- **Played and discarded cards fly the other way**, from the hand (or the player's name) or the table
  (`cardsPutDown()` in `src/app/plays.ts`). They show the side they land on, so a card played face down
  never shows its face to anyone.
- **My own dragged cards don't fly**: I have already carried them. A drag and a button send the same
  action, so the button says where the card was (`leavesMyHand()`), and without that there is no flight. It
  has to be measured before sending anyway, because the card then leaves the page.

### 18. Looking at the first N cards (Intuición)
"Ver las primeras…" shows only the top N cards, to put them back in any order on the top
and/or the bottom. Searching the deck would reveal all of it.
- **The cards leave the deck** while someone looks at them (`GameState.peeks`), as at a
  real table. So a draw or a shuffle by someone else affects only the rest, and can't
  change what I'm arranging.
- **`peeks` is not part of `Player`**: `viewFor()` copies players into everybody's view, so
  ids there would leak. Others only get `peekCount`.
- **One action returns them all**: `returnPeeked {top, bottom}`, both in draw order. The
  server checks they are exactly those cards. Cancelling sends the original order.
- **Leaving puts them back** on top as they were, or they would be lost.
- **One sortable list, not two.** "The rest of the deck" is an item of the row that can't be
  dragged: left of it is the top, right of it the bottom (`PeekDialog.tsx`). The row reads
  like the resulting deck.
- `predict()` covers `returnPeeked`, so the dialog closes at once and "Listo" can't be
  pressed twice.
- To *keep* some of the cards, a player puts them first and then draws them.

### 19. The discard pile becomes the new deck
"Barajar y mandar al mazo" sends one action, `recycleDiscard`.
- **It moves and shuffles in one step.** The order of the discard pile is public, so with
  two steps a forgotten "Barajar" (or a draw in between) would make the next draws known.
- **Only the discarded cards are shuffled, and they go below the deck.** Cards someone placed
  on top (§18) stay there, and a player who needs more cards than the deck has can
  recycle first and then draw them all.
- **It isn't automatic** when the last card is drawn: this is a sandbox, and players may
  want to look at the discard pile first.
- It isn't predicted (§15): the client can't know the result of a shuffle.

### 20. The rules live in a self-contained `knowledge/` folder
The manual, FAQ and card texts are written as Markdown with frontmatter, for a future MCP
and for other projects.
- **No RAG or vector database**: everything together is about 45k characters (roughly 15k tokens), so it fits in one
  prompt. Embeddings could be generated from these files later.
- **It doesn't depend on the app**, so it can be moved. Card ids match `CardKind`.
- **The expansion is a folder inside, with only what changes.** Repeating the shared cards would leave two texts to keep equal, and mixing
  both games in one file would put the expansion into answers about the base game.
- Format, sources and which one wins: [`knowledge/README.md`](../knowledge/README.md).

### 21. Rotating table cards in 15° steps
E / R, or ↺ / ↻ in the action bar, send `rotate {cardId, by}`.
- **Fixed steps instead of free rotation.** One step is one message, and 15 divides 90, so a
  card can always be straightened (the protocol only accepts multiples). Turning freely while
  a key is held would need an animation loop and a separate "send it when released" step.
- **Holding E / R repeats the step**, at most every 100 ms (`useCardKeys.ts`). It uses the browser's own
  repeated `keydown` instead of a timer: a timer would keep turning the card if the `keyup` were lost
  (switching windows). The limit makes it possible to stop at an angle and saves messages. A hold
  stays on the card it started on, even if the pointer moves to another. F doesn't repeat.
- **`by` is relative**, so quick presses, and two players turning the same card, add up.
- **The angle isn't wrapped at 360.** The CSS transition on `.card` goes from the old number to the
  new one: 345 → 360 turns 15°, but 345 → 0 would spin all the way back.
- **It is stored in the table card**, so a card that leaves the table forgets it.
- **Only the picture turns** (`.card`), not the button around it (`.table-card`): dnd-kit measures that
  one, and a tilted card would be dropped in the wrong place.
- Phones use the buttons, in the ⋯ menu (§24). A handle on the card's corner was considered, but it is hard to
  tell apart from dragging the card on such a small target.

### 22. Players who vanish when the server stops
`connected` is saved with the game, and only the socket's close event turns it off. If the server
stops first (Ctrl+C in dev, a crash), that event never comes: the room stayed in the lobby
forever and dealing gave cards to someone who wasn't there.
- **The open sockets are the truth.** `GameRoom` compares them with the saved players and
  `dropMissing()` makes the others leave. Sockets survive hibernation, so sleeping rooms are safe.
- **It runs when the room starts**, so whoever enters sees the right players, **and every 5
  minutes** while there are players, for rooms nobody opens again.
- **An alarm, not `setInterval`**: alarms are saved, so they still fire after a restart, and the room
  can hibernate in between. Each one costs a request and a written row (288 a day per open room; the
  free plan has 100,000 of each).
- Not covered: a connection that dies without closing (Wi-Fi lost) still counts as open until
  Cloudflare notices. That would need a ping from the client.

### 23. The lobby refreshes on request
The room list loads when the page opens, with "Actualizar", and when the player comes back to
the tab (`src/app/useRooms.ts`).
- **It used to poll every 3 s.** A lobby left open all day made about 28,800 requests, 29% of
  Cloudflare's free daily limit, for a page that people look at for a few seconds.
- **At most one load every 10 s**, with a countdown on the button. This is a courtesy, not
  protection (reloading the page skips it). After an error there is no wait.
- **Coming from a room, the first load waits 0.5 s** (`App.tsx`), so the server has seen the player
  leave. Otherwise the list still counted them, and nothing would correct it.
- **`Lobby.list()` never writes**, and `setPlayers()` only when the number changed: written rows are limited too.
  Player counts are saved by `setPlayers()` when they change.
- Pushing changes over a WebSocket would be instant, but it isn't worth the extra connection handling.

### 24. Closing menus, and the back button
On a phone the action bar can cover its own card, so tapping the card again wasn't a way out, and
the back button left the room.
- **`CloseWatcher` for Escape and Android's back button** (`src/app/useCloseRequest.ts`). It is the
  browser API for this. The alternative, adding fake entries to the history, is easy to get wrong:
  closing the menu another way leaves an entry behind, and "back" then seems to do nothing.
- **Older browsers only get Escape.** iPhones have no back button, and swiping back may still leave the
  room. ✕ and a click outside work everywhere.
- **A click outside the action bar isn't swallowed** (unlike the pile menu's backdrop), so tapping
  another card selects it at once.
- Moving the bar away from the card was discarded: small or landscape screens have no room for it.
- **On phones, turning a card and returning it to the deck are behind ⋯** in the bar, which would otherwise cover most of the
  table. It opens the same menu as the piles; a click outside goes back to the bar. Both versions are always in the
  page, and a media query shows one: no JavaScript has to know the size of the screen. The labels
  of the piles do the same (`Pile.tsx`): on phones, the number over the card, or the name inside an empty pile.
- **The menu stays open while turning a card** (`repeatable` in `PileMenu.tsx`): at 15° per press, opening it again
  each time would be tedious. The three buttons share a line, so the menu doesn't cover the card.
- "Barajar" is in the deck's menu because the buttons took too much space on phones.
- **What affects the whole game is behind ☰**, on every screen, so there is one version to maintain. ⋯ always means
  "this pile or card". Without those buttons the row above the table on phones is only as high as a card.
- **Orb, gem and ☰ are one group**: a column beside the table, or a row on phones and in wide but low windows, where a column
  would push ☰ out of view.
- **"Ayuda", also there, replaces the hints that were always on the screen** (`HelpDialog.tsx`), so adding one takes no
  room from the table. It shows the keyboard and the touch hints everywhere: guessing the device is unreliable.
- **The row of players can be hidden** ("Mostrar jugadores", in "Opciones"), and is at first on phones, where it takes a tenth of the table. So
  everything needed while playing is also in the corners (`PlayerCorners.tsx`): the hand size, and "(buscando en el mazo)",
  or someone could look at the deck unnoticed. Flights to a player go to their corner if there is no row. Only
  removing someone needs the row, but that is rare. The choice is of this browser (`localStorage`), not of the room.
- **The corners are a layer over the cards**, names included, so no card can cover the notice.
- **There is no "draw N"**: the rules draw one card per action, and a click on the deck does that. Dealing is
  part of starting a game (§38). The server still accepts any number in `draw` and `deal`, so bringing
  the inputs back would only be a change of the UI.

### 25. Four seats
Every player has a `seat` (0 to 3) from when they first join (`src/shared/seats.ts`). It is a number of its
own, not the position in `players`, so nobody else moves when a player goes.
- **The room decides who gets in**, in `join()`. "Llena" in the lobby is only a hint: it counts connected
  players, and a direct link skips the lobby.
- **An absent player keeps their seat**, because the server can't tell a lost connection from a closed tab.
  But if the room is full and they have no cards (nor orbs or gems, §34), a new player takes it. "Reiniciar" empties every
  hand, so it also makes those seats available.
- **A refused player gets a close code** (`ROOM_FULL_CODE`), so the page can say why and stop reconnecting.
  Browsers don't let a page read the HTTP status of a failed WebSocket.
- Rooms saved before seats existed get them when they load (`assignSeats()`).

### 26. An area of the table for each seat
Everyone sees the same table with their hand below it, so two players used to drop their cards on the same
spot. Now each seat has a color and a quarter of the table (`areaOf()` in `src/shared/seats.ts`).
- **The same 2 × 2 on every screen.** Positions are shared, so with another layout on phones a card in my
  area would show up in someone else's.
- **Fixed corners**, even with two players (who sit opposite each other). Areas that grew would move
  their borders when a third player joins.
- **Only a guide.** The server doesn't know about areas: attacking someone, or playing in the middle, is
  just dragging a card there.
- **Cards played with a button** go to the first gap in my area (`playPosition()`), looking at the cards and
  not at how many there are, so the gap left by a discarded card is used again.
- **Color comes from the seat** (`data-seat` in CSS), and always next to a name: not everyone can tell the
  colors apart. No green (the table) and no yellow (what is selected).

### 27. My area is always at the bottom
Players in the top seats see the table turned half way, as from the other side of a real one. Otherwise they would
have to drag every card from their hand across someone else's area.
- **Only the client knows.** The server, the saved positions and the actions use one shared table.
  `seenFrom()` converts in the four places that touch the screen: cards, areas, drops (`readDrop()`)
  and the start of a card's flight. The rest of the code never sees a turned position.
- **A half turn, not a mirror.** At first it was a mirror, which kept left and right the same for everyone. But a clock in
  a mirror runs backwards: once there were turns (§40), clockwise for some players was counterclockwise for the others.
- **Only the positions turn.** The cards stay upright, so everybody can read them.
- **Not a swap of the two halves**, which would send a card in the middle of the table to an edge.
- The price: "the card at the top" isn't the same for everyone. Colors and names are.

### 28. Leaving for good
"Salir" sends `giveUpSeat`: the hand goes face down to the player's area and the seat is free. Any other
way out (closing the tab, Android's back button, losing the connection) only closes the socket, and the
player keeps their seat and hand (`leave`).
- **An action, not a side effect of closing**, because the server can't know why a socket closed.
- **The page waits for the answer** (`left`) before it goes to the lobby and closes the socket. If it left
  at once, a message lost on the way would go unnoticed.
- **All the tabs of that player get it.** Another tab would reconnect later and take a seat again.
- **Without a connection "Salir" still leaves**, but the server never hears about it, so the seat is kept.
- **Face down on the table, not on the discard pile**, which is public: a hand stays secret.
- It asks only if there are cards to lose. Without them, coming back is one tap.

### 29. Reloading when the script is missing
Each version's script has its own name, and a deploy removes the old one. For a minute or two Cloudflare
still gives the old page to some visitors, and without its script it stayed blank.
- **A few lines in `index.html`** notice the failed script, show "Actualizando el juego…" and reload
  every 3 s. After 8 reloads they stop and show "Reintentar", in case something is really broken.
- **They can't be in the app**, which is what didn't load. That is why they are plain JavaScript.
- The missing script doesn't answer 404 but `index.html` (`notFoundHandling: 'single-page-application'`).
  The browser refuses to run it as a module, which is also an `error` event.
- People already playing aren't affected: their app is loaded, and only the socket reconnects.
- Discarded: keeping the old files in each deploy. It needs an extra step to maintain.

### 30. Removing absent players
Someone who closes the tab keeps their seat (§28), which could block a full room. ✕ next to the name of
an absent player sends `removePlayer`, which does the same as if they had left for good.
- **Anyone can do it; there is no host.** The host could be the absent one, and would need a successor. The app
  already trusts the players: "Reiniciar" is available to everybody and does much more.
- **Only absent players.** Someone connected could join again at once, so removing them would also need a
  list of banned players.
- **The server checks again**, because the player can come back while someone answers the confirmation.
- **A mistake can be fixed.** A locked phone looks absent, so the wrong person may be removed. Their
  cards are still face down on the table, and they can join again unless the room filled up. If it happens
  often, ✕ could wait until they have been away for a minute (it needs the time when they left).

### 31. Holding a finger on a card zooms it
Touch screens have no hover, and holding already picks up a card of the hand (§14). **Movement decides,
not time**: a finger that moves drags (or scrolls), and one that stays still for 500 ms zooms.
- **The zoom never blocks a drag.** `useTouchZoom` only watches the finger. dnd-kit gets the same events, so
  moving with the zoom open closes it and the card is already being dragged.
- **It stays open after lifting the finger**, which would otherwise cover the text. Any tap closes it, and only
  that. The back button too (§24).
- **A click after a long press is ignored.** Some browsers send it, and it would select the card.
- **Not for face-down cards** (nothing to read) **or the piles**, where Android's long press opens their menu.
- If it feels wrong on real phones, plan B is a "Ver" button in the action bar, which is already crowded.

### 32. Changing my name
The name lives in the browser (§9), and each room keeps a copy. In a room a change does two things: `App` saves
it for the next time, and `rename` tells the server, so everybody sees it at once.
- **It doesn't reconnect.** Connecting also sends the name, so reconnecting would work, but everybody
  would see me leave and come back. `useRoom` reads the name each time it connects instead; otherwise a
  reconnection hours later would bring the old one back.
- **"Mesa de Ana" keeps its name** if Ana changes hers: it is the room's name, given when it was created.
- Another tab of mine in a room keeps the old name in memory, and brings it back if it reconnects. Reloading it
  is enough.

### 33. Showing my hand to one player (Espía, Asaltar)
"Mostrar" sends `showHand {to, cardIds}`. That player gets those cards in `PlayerView.shown`, which opens a
dialog, as with the deck search (§13).
- **The cards stay in my hand.** The first idea was to give them away and get them back. That takes many taps
  on a phone, mixes two hands, and loses cards if someone leaves halfway. Here only who can *see* them changes.
- **The owner starts it**, never the one who looks. So nobody can look at a hand without permission, and no
  request and answer are needed.
- **Showing only one card**, a rule of the expansion, is deselecting the rest. The dialog selects the whole hand
  when it opens, but never adds a card or changes the player afterwards: that could reveal something by accident.
- **"Quedármela" is always offered**, also for Espía. The app doesn't know which card was played (§4), so the
  players apply the rule. `takeShown` ends the showing, so nobody can keep two.
- **`endStaleShows()` runs after every action**, so no action has to remember it. A card that leaves the hand
  is no longer shown, and it all ends if either player disconnects.
- **`shows` is not part of `Player`**, like `peeks` (§18). Everybody gets only `showing {to, count}`.
- **Only the end is predicted** (§15), to close the dialog at once. A kept card arrives with the server's view,
  which is what starts its flight (§17). The owner sees which card flies away; the others see its back.
- Accepted: ids don't change, so in DevTools a card I was shown can be recognized later face down (§1).

### 34. Orbs and gems
`Player.tokens` holds two counters. `askToken` and `discardToken` change mine by one, and `formGem` turns 3 orbs into
a gem in one action. They are public, so they are part of `Player` and need no filtering in `viewFor()`.
- **Nothing is automatic**, not even 3 orbs becoming a gem, although the manual says so. Someone can answer to the
  third orb (Interrupción, Anulador), and the app can't know when everybody has finished (§4). There is no
  limit either: with 2 orbs, Energía takes you to 4.
- **Except for Balanza** (expansion), which swaps everything two players have: `swapTokens`. By hand, both would have to remember the
  numbers and change them one by one. It doesn't ask the other player, as at a real table, and doing it again undoes it.
- **Only mine.** Paying an orb is discarding it while the other player asks for one, and whoever loses a gem in an
  attack discards it. So no action is needed to give or destroy.
- **The supply is also the button**, like the deck. It takes no more room than the picture the orbs fly from.
- **They fly like cards** (§17), worked out from two views by `tokensMoved()`. That is how others notice it in time.
  It isn't predicted (§15): with my own guess on screen there would be no change left to animate.
- **The counts are in each player's corner**, not in the top bar, which doesn't fit on a phone. They are a layer
  over the table (`PlayerCorners`), so that cards never cover them, and only mine take clicks.
- **SVG drawings** (`public/tokens/`), sharp at any size and under 2 kB each. Only `hand.svg` is larger: it has a small copy of the card back inside.
- An absent player with orbs or gems keeps the seat, as with cards (§25).

### 35. Red gems belong to a card
The red gems (`[gema de vida]`) are the life of an object, so each card on the table has its own count.
- **The printed number is only the start** (`PRINTED_LIFE_GEMS`). The expansion has cards with several, and one that adds a gem
  to any object. `TableCard.lifeGems` is stored only once someone changes it, so rooms saved before need nothing.
- **It is part of the card's place on the table**: it moves and turns with the card, and is gone when the card
  leaves. Discarding needs no extra code.
- **At zero nothing happens** except that the gem turns grey. As with the third orb (§34), someone may still answer.
- **Buttons, not dragging a gem onto the card**: a card is about 50 px wide on a phone, under the finger. Dragging could be added later as another way to send the same action.
- **Not sent for face-down cards**: it would say that the card is an object. The error is also the same for
  any card that can't have them.
- **It pops when it changes**, on every screen, by giving the element a new `key`, which plays its CSS animation again.

### 36. Plain CSS, without a framework
The project started with plain CSS and nobody wrote down why. Reviewed on 2026-12-31, and kept:
- **Much of it is unusual** (the 3D flip, positions from table coordinates, seat colors, flights), and would be
  custom CSS in Tailwind too. It is one file of about 400 lines, for one main screen.
- **Reuse comes from variables and React components**, which a framework wouldn't replace.
- **What we give up**: a ready-made spacing scale, and styles that can't clash (our class names are global).
- **When to reconsider**: with many ordinary screens (profiles, settings), Tailwind. If only the file gets
  uncomfortable, CSS Modules, which Vite already supports.
- **One breakpoint, found by looking at what breaks**, not copied from a list: there is no standard one. There was another at
  400px, until the number inputs that didn't fit were removed (§24).

### 37. A counter for the cards that need one
Bomba explodes after 2 turns of its owner, and Cofre, a card of the expansion, collects an
orb per turn. Both need the same: a number on the card. So there is one `TableCard.counter`, not a feature for each.
- **`CARD_COUNTERS` says which cards have one**, and its icon if it isn't the default hourglass. For Cofre,
  `cofre: { icon: 'orb' }` was all it needed. Other cards show nothing: the action bar has little room on a phone.
- **The icon is in that map, not in CSS**: the card and the action bar both draw it, and the list of cards is needed
  anyway, also by the server.
- **It always counts up from zero**, so it means the same on every card. The players know when to stop.
- **Nothing is automatic**: the app doesn't know whose turn it is (§4), so someone presses +, and the explosion
  and the orbs of Cofre are done by hand.
- **Separate from the red gems** (§35), because a card can have both. The rest is the same: public, lost when the card
  leaves the table, not sent while it is face down, and predicted.

### 38. Starting a game, and the barriers
`start` gathers and shuffles everything, deals 3 cards to each connected player and sets 2 aside as their barriers.
- **One action, not several messages**: nobody can draw in between, and nobody sees a half-started game. It works in the
  middle of another game too; the dialog warns if there is something to lose.
- **Shuffled once.** Fisher–Yates (`rng.ts`) gives every order the same chance, so a second pass adds nothing. Shuffling
  several times is for hands, which leave cards that were together near each other.
- **`GameState.barriers`, not in `Player`**, which is public: the ids are secret even for their owner, who placed them
  without looking. Everybody gets only `barrierCount`.
- **No entry is not the same as an empty one.** Whoever sat down after the start has no barriers and shows nothing. With
  none left, the padlock becomes a beer, because the next 3 gems win.
- **They leave with their owner**: face down on the table with the hand, or 2 cards would vanish from the game. For the same
  reason, they keep the seat of someone absent (§25).
- **`gameNumber` tells the client that it is another game**, or the flights (§17) would guess that the new cards came from
  the table or from another hand.
- **`deal` and `draw` with any number remain in the protocol**, without a button. The tests use them.
- **Breaking a barrier is a button too** (`breakBarrier`): it takes 3 gems and puts one of the two cards in the hand. The manual
  says that it is instant, but someone may answer to the third gem, as with the third orb (§34). The client doesn't say
  which card: nobody knows them, so there is nothing to choose. It flies from the padlock.
- **Adding one** (`addBarrier`, in the deck's menu) serves two needs with one action: starting a game by hand, and
  undoing a barrier broken too soon, after sending its card to the top of the deck. That is why it goes first in line:
  the next one to break is the same card. The 3 gems don't come back by themselves, and there is no limit of 2, because
  the app doesn't enforce the rules (§4). A game started by hand has no turns until someone uses "Asignar turno" (§40).
- **`reset` changes `gameNumber` too**, since the next game may be started by hand. The first one in a room may have no number.
- **The menu of orbs and gems always shows every option**, disabled if it can't be used now, so that players learn what
  they are for. With `aria-disabled` instead of `disabled`, or the keyboard and screen readers would skip them.

### 39. Winning
`drinkBeer` needs 3 gems and no barriers left, and stores `GameState.winner`. Every client then shows `GameOverDialog`, with a
message for the winner or the losers.
- **A button with a confirmation, not automatic**, as with gems and barriers: someone may still answer to the last gem.
- **It doesn't lock the table.** This is a sandbox (§4), and people like to look at how it ended. The winner's corner still says it
  after closing the dialog. `start` and `reset` forget the winner.
- **`winner` has the name too**, because they can leave before the others have read it.
- **The message is picked at random in each browser**, not by the server: nobody needs to see the same one.
- **Whoever joined after the start sees no dialog**, only the winner's corner: they didn't lose.
- **Closing the dialog is remembered by `gameNumber`**, only on that screen, so it opens again if someone wins the next game.
- **The winner can undo it** (§47), if someone did answer to the last gem. That forgets that the dialog was closed, because the same game can be won again.

### 40. Turns
`GameState.turn` says who has the turn and in which direction it goes. `src/shared/turns.ts` works out who is next.
- **Only a sign.** The app doesn't stop anyone from acting out of turn, because the rules allow a lot of it (instants, Flash + Apurarse).
- **The order is that of the seats around the table**, so nobody has to change places: the dialog only asks who is first
  and the direction (with 3 or more). It relies on the half turn of §27.
- **"Al azar" is chosen by the server**, as every shuffle.
- **It can't get stuck.** Passing skips who is away, and anyone can pass for a player who went away during their turn. If that
  player leaves for good, `standUp()` moves the turn on.
- **`pass` says whose turn it ends**, so two players who press it for an absent one don't skip the next. It is
  predicted (§15), which disables the button at once: a double click would be an error.
- **"Asignar turno"** (`setTurn`) changes only the turn: for a game started by hand, a "Paso" by mistake or the wrong
  direction. Anyone can use it. It shares `TurnDialog` with "Iniciar partida", but opens with the current turn, so
  accepting changes nothing by surprise. Not after somebody wins, since a finished game has no turns.
- **A wizard, not an hourglass**, which is the counter of Bomba (§37). `public/tokens/wizard.webp` is the head of `tabletop/wiz2.jpg` (not in
  git), cut out, a bit brighter, and with a yellow outline: the dark hat couldn't be seen on the dark label. It was a lightning bolt before. The
  glow of the area is what is seen from afar, and the icon doesn't depend on telling colors apart.

### 41. Asking before doing something serious
Leaving with something to lose, "Reiniciar", removing a player, "Tomar cerveza" and swapping or discarding a ring ask first, with `ConfirmDialog`.
- **Not `window.confirm()`**, which looks foreign and stops the page: nothing the others do is seen until it is answered.
- **The state holds only what is asked** (`Asking`), not the text. `questionAbout()` works it out on every render, because
  the game goes on: the text follows my cards, and the question goes away if it makes no sense any more (the player came
  back, somebody else won). The server checks again anyway.
- **"Cancelar" has the focus**, so an Enter by accident does nothing. The other button says what it does, in red if something is lost.
- **`role="alertdialog"`**, so screen readers read the text as soon as it opens.

### 42. Creating a room, private rooms and sharing
`NewRoomDialog` asks for a name (or "Mesa de Ana"), the game and if the room is private. `POST /api/rooms` checks it with `newRoomSchema`.
- **A private room is one with `isPrivate` in the `Lobby` DO**, which `visibleRooms()` leaves out. The lobby knows it only to delete it (§49).
  Whoever has the link can enter, so its id is a whole UUID, too long to guess, instead of 8 characters.
- **It has no name**, because only the list shows it.
- **No password yet.** The room itself would have to check it, since a link skips the lobby: store a hash when it is
  created, limit the attempts, and keep it out of the URL. It is only better to be listed but closed.
- **The game (base or expansion) is chosen here** and can't be changed later: see §44.
- **Sharing uses what the browser has**: `navigator.share()` opens the share menu of the phone, with WhatsApp among the rest, so no app
  needs its own button. It and the clipboard only exist over HTTPS or on localhost. Without them, that button is hidden and
  the link is selected to copy it by hand.

### 43. "Opciones": how each one sees the game
☰ → "Opciones" (`OptionsDialog`) has what is chosen once, not while playing: the row of players and the background of the table.
- **Of this browser, not of the room** (`localStorage`). The background doesn't affect the game, so there is nothing to agree on, and
  the server doesn't know about it: no message, state or validation.
- **Applied at once**, with the table in view behind the dialog, so there is no "Guardar".
- **`data-background` and CSS** draw it. The browser downloads an image only when a rule that uses it applies, so whoever
  keeps the green one downloads none. The dialog shows thumbnails of about 1 KB, not the images.
- **To add one**: `scripts/optimize-tables.mjs`, `BACKGROUNDS` in `useBackground.ts` and its two rules in `index.css`.

### 44. Two games: base and expansion
A room plays the base game or the expansion (School of Mages: 50 cards, 31 kinds). `DECKS` in `src/shared/cards.ts` has the cards of each.
- **A card that is in both games has one kind** (`fuego`), so its name, red gems and counter are written once. Only the art and the
  number of copies change. With separate kinds, every list would need each card twice.
- **The art comes from a React context** (`GameContext`), because cards are drawn inside every pile and dialog, and nothing in between
  cares. `cardImage()` requires the game, so TypeScript finds any place that forgets it.
- **The Worker creates the room's state** (`GameRoom.setUp()`) before answering `POST /api/rooms`. Until then the state was made
  when the first player connected, which is still what happens with a URL typed by hand: that is a base game.
- **`game` is optional in what is saved.** Rooms from before the choice don't have it, and are of the base game.
- **The art is in English and the app in Spanish**, so the names of the new cards are our translations.

### 45. The rings (expansion)
Each player gets 2 of the 10 rings at random when a game starts: public powers, that are read now and then.
- **Not cards.** They are `Player.rings`, so they can't end up in a hand or a pile, and need no filtering in `viewFor()`. Eight more
  cards wouldn't fit on the table of a phone either.
- **There is no pile of rings in the state.** There is one of each, so the ones left are those nobody has (`src/shared/rings.ts`).
- **An icon of 28 px in the corner**, beside the name on phones, where there was room. A tap opens both rings large. They are one
  button because two icons that small, side by side, are easy to miss with a finger.
- **On phones "(yo)" gives them its place**, only when there are rings. My corner is always the one next to my hand.
- **The dialog puts one above the other when they don't fit side by side** (`flex-wrap`): half a phone is too narrow to read them.
- **Rings keep the seat of an absent player**, like orbs and gems (§25).
- **"Usar poder" only tells everybody that it is spent** (`Ring.used`): the players do what it says. The icon turns grey, but not the
  large picture, because the effect that is always on still works. It can be undone, so it doesn't ask first.
- **Swapping and discarding ask first** (§41): the ring goes back with the ones nobody has, and can't be chosen again. The old one
  still counts as taken while the new one is chosen, so it is always different. There is no discard pile of rings: with 4 players only 2 are left.
- **Posibilidades has a counter** (`RING_COUNTERS`), with the same − and + as the cards (§37), for its free card every 3 turns. It
  goes 1, 2, 3, 1: one + per turn, and nothing to reset. At 3 the icon lights up. It isn't moved by "Paso", since turns can be
  skipped or corrected, and a count that is wrong by itself is worse than one that is forgotten. Trucos has it while it
  copies that ring (§54).
- **"Ver anillos" in ☰ shows all 10** (`AllRingsDialog`), with who has each one, to look up those that nobody has. Only to read. It isn't a
  button next to the orb and the gem: those give one, so that one would seem to give a ring. Escape or "back" goes from a ring to the list.
- **In the dialog both rings share their rows** (CSS `subgrid`), so the same buttons are aligned although only some rings have a counter
  or a power.
- **An empty place in my corner takes a random one**, for a game started by hand. It isn't a button next to the orb and the gem because it is
  rarely needed, and that row is full on small phones. It also makes the limit of 2 visible.

### 46. "Usar" and "Consumir"
Both do what "Descartar" does, but mean something else in the rules: the effect was applied (Plagio can copy an object that was
consumed, not one that was discarded). A second button that did exactly the same would only confuse, so there is a notice that tells them apart.

- **One action, `use`**. The client doesn't say if the card was used or consumed: `howToUse()` works it out from the kind and
  the place, and also decides if there is a button. This is an exception to "the server doesn't enforce the rules": a notice that says
  "consumió" about a card that can't be consumed would be false.
- **`lastMove` in the state, not a history**. Clients show it when its version changes (`MoveNotices`), so who has just arrived isn't told old news.
  A log of the game would start here: a list in place of the last one. It also tells what was undone (§47).
- **It leaks nothing**: the discard pile is public. A card played or drawn isn't told, because it may be secret.
- **Bomba has "Explotar" instead**, only on the table. It can't be consumed: it explodes after 2 turns. The app doesn't check
  the counter, and destroying the other objects and taking the orb are done by hand, like every effect.
- **Flash with an object** needs no special case: use Flash, play the object, consume it.

### 47. "Deshacer"
Most mistakes can be corrected by hand, as at a real table. `undo` is for the few that can't, or only by looking at secret cards:
"Barajar y mandar al mazo", "Barajar", "Agregar barrera", "Abajo del mazo", "Tomar cerveza" and the power of the Anillo de Energía (`UNDOABLE` in `src/shared/undo.ts`).
- **It saves what the action changed, not a log of the game.** Replaying a log would need the same shuffles and the same code,
  and a deploy in the middle of a game changes the code. A copy of the whole game would also undo what the others did since.
- **Possible while the deck is exactly as the action left it.** All but the last two change it, so the cards they put there are still there, and taking
  them back can't lose or repeat any. What happens in the rest of the table is kept. Once somebody draws, it is too late.
- **The beer moves no cards**, so it can be undone until another game starts. The gems weren't spent, and the turn goes back to who had it,
  unless they left the table. The winner has to close the dialog first: a button to cancel a victory doesn't belong in its celebration.
- **The Anillo de Energía moves no cards either.** "Marcar como no usado" already takes it back by hand, but it doesn't say that it frees the
  cards, and after choosing the wrong ones players look for "Deshacer". Only while every chosen card is still marked: otherwise a
  power half spent would come back whole. Swapping orbs and gems isn't here, because swapping again is easy to find (§34).
- **Checked when needed** (`undoOf()`), not forgotten when the deck changes: cards also go back to the deck when somebody vanishes (§22),
  and every new way would have to remember it.
- **Only the last one, and only for who did it.** Everybody is told (`lastMove`, §46), because it could be used to cheat.
- **`GameState.undo` is secret**: it has the order of the deck. `viewFor()` sends only `canUndo`, the name of the action, and only to that player.
- **No extra cost**: it is saved in the same row as the game, so there are no more writes than before.
- **The button is always there, disabled if there is nothing to undo**, so ☰ and the others never move under a finger. ☰ is still the last one.
  Where the four don't fit, they are narrower or two by two. `e2e/table.spec.ts` checks many sizes.
- **Not yet**: swapping or discarding a ring, "Reiniciar" and "Iniciar partida". They ask first (§41), and they change the players, who come and go meanwhile.

### 48. The deck moves when it is shuffled
Shuffling changed nothing on the screen, so nobody knew if it had worked. Now some cards lean out to both sides and come back (`ShuffleAnimation.tsx`).
- **`GameState.shuffles`, a count.** The flights (§17) compare two views, but here both are equal: the order is secret. A number that goes up
  says that it happened and nothing else. Everybody sees it, as at a real table.
- **Every shuffle counts**: "Barajar", "Barajar y mandar al mazo", "Iniciar partida" and "Reiniciar". Undoing one doesn't.
- **CSS, not the Web Animations API** as the flights: the cards don't go anywhere, so there is nothing to measure.
- **0.6 s, and never in the way**: it is drawn over the deck without receiving clicks. With `prefers-reduced-motion` nothing moves.

### 49. Rooms are deleted after 6 hours empty
The lobby only lists rooms with players, so an empty one looked gone, but its game was saved forever and its link still worked.
- **6 hours, not at once**: everybody may lose the connection, or stop to eat, and the game should still be there.
- **A cron, every hour** (`triggers` in `cloudflare.config.ts` → `scheduled()` in `worker/index.ts` → `Lobby.deleteEmptyRooms()`). So a room
  lasts between 6 and 7 hours. It used to be an alarm in each room, but a failed alarm is only retried 6 times in a couple of minutes: if it
  fired with the daily limit reached, that room would have stayed forever. If a run of the cron fails, the next one does its work.
- **The lobby follows every room**, because a Worker can't ask Cloudflare which objects exist. It saves when the number of players
  changed (`changedAt`), and hides the private ones in `visibleRooms()`.
- **The room has the last word** (`deleteIfEmpty()`): with somebody connected it refuses, even if the lobby believed it was empty.
- **Rooms that seem occupied are asked too**, after 6 hours without changes: the news that the last player left can be lost. If it was,
  their 6 hours start then. A room leaves the lobby's list only once it answers that it was deleted.
- **Rooms from before this** aren't in that list. They get in the first time they report their players, which their pending alarm also does.
- **Also a room where nobody ever entered**: it counts from when it was created.
- **`deleteAll()`** leaves nothing stored, and a Durable Object with nothing stored stops existing.
- **Only "Crear partida" creates rooms.** Any address used to, always with the base game, so an old link would have opened an
  empty table, maybe of another game. Now the server closes the connection with `ROOM_GONE_CODE`, as with a full room, and the page says "Esta mesa ya no existe".
  Nothing is written before that check, or looking for an old room would store it again.

### 50. When the daily limit is reached
Cloudflare's free plan stops what needs the server until 00:00 UTC. The page itself always loads, so it can explain it (`OutageNotice`).
- **What the page is told**: `429` over HTTP, `DAILY_LIMIT_CODE` when it connects, and an `outage` message to everybody when an action can't be
  saved. Cloudflare answers 429 by itself when the requests run out, without running our Worker.
- **"Unavailable" when it isn't sure** (`outageOf()` in `src/shared/outage.ts`). The limit has no error code, only a text that Cloudflare
  doesn't document, and it couldn't be tried for real. If the players get the vague message on a day that the limit was reached, look for the real
  text in the log and add it there.
- **The server saves first and then changes its memory** (`GameRoom.save()`), so after a failure the game is the last one saved. Going on
  without saving would lose those moves later, when the object restarts.
- **The page finds out by itself too** (`useRoom.ts`), because we don't know what Cloudflare does with the connections already open: after 3 failed
  connections it asks over HTTP, since a WebSocket doesn't say why it failed; and an action without an answer for 10 s makes it connect again.
  If not even HTTP answers it may be the player's connection, so it goes on with "Reconectando…".
- **It doesn't reconnect by itself after that.** There is a "Reintentar" button, or every forgotten tab would use up the next day's limit.
- **There is no warning before the limit**: the app can't see how much was used.

### 51. The chat
`src/shared/chat.ts` has the rules, and `src/app/Chat.tsx` the button, the dialog and the notices.
- **It isn't part of `GameState`**: undoing or restarting a game must not touch it, and the game is sent whole after every move. It has its own
  message (`chat`), its own storage key, and it is deleted with the room.
- **The server signs it**: the page sends only the text, and the server adds who, when and their color. The name is saved as it was then.
- **Cost**: one written row per message, like a move. It is saved each time because Cloudflare unloads idle rooms from memory. So there are
  limits: 200 characters, the last 50 messages, and 5 every 10 s. The server allows 10, since messages can arrive closer together than they were sent.
- **`chatHistory` is sent before the first `state`**, which is when the table appears: what was already there doesn't count as unread.
- **No optimistic update**: a message appears when the server sends it back. If it can't be sent, the text stays in the box.
- **The dialog is in the upper half of the screen**, so the keyboard of a phone doesn't cover it, without measuring the keyboard.
- **The button is below the other four**, in the height that the piles already used on phones. In wide and low windows the names of the
  piles go on top of the cards to leave room for it.

### 52. The log of moves ("Registro")
The second tab of the chat dialog: "21:05 Ana robó 3 cartas". `logged()` in `src/shared/log.ts` writes an entry after each action.
- **It only says what everybody saw**, so it is the same for all and there is nothing to filter: a card has a name only if it was face up or went to
  the discard pile. Taking one from the discard pile doesn't say which, as on the screen. `log.test.ts` plays thousands of random moves and checks it.
- **One function with every action, without `default`**: when an action is added, TypeScript asks what its entry says. `null` is for what is only
  arranging things (dragging, rotating), and for connecting and disconnecting, which phones do all the time.
- **Text, not data**: nothing else uses the entries. An AI player or statistics would need the actions themselves.
- **Saved inside `GameState`**, so it costs no extra written rows. A new game keeps it. It is apart from `applyAction()` because it needs the time,
  and the game core has no clock: `applyAndLog()` in the worker joins them.
- **Sent apart from the view**: all of it when connecting (`chatHistory`), and then only what is new, with the `state` that it caused.
- **Repeated moves are one entry** ("robó 3 cartas"): it grows while it is the last one, so the page replaces the one with the same id (`mergeLog()`).
- **The last 50**, apart from the 50 messages: there are many more moves, and they would push out the conversation.

### 53. Anillo de Energía: cards that become instants
Its power: "Up to 3 cards in your hand become [instant]". They cost no action points, and an object doesn't have to be put on the table first.
- **The cards stay in the hand, with a mark.** Without it, players left them face down on the table to remember them, and the hand count was wrong.
- **`GameState.instants`, secret**, with the same shape as `peeks`. The others get only `instantCount`; a hand shown to somebody goes without the marks.
- **One action, `useEnergy`**, marks the cards and the ring. With two, the ring could be spent without cards. "Marcar como no usado" takes both back, and so does "Deshacer" (§47).
- **`forgetInstants()` runs after every action**, like `endStaleShows()`: a card that leaves the hand is a normal one, for whoever takes it and if it comes back.
- **`howToUse()` gets `instant`**, so a marked object has "Consumir" in the hand. Spells already had "Usar".
- **The yellow cards and the Bomba can't be chosen** (`canBeInstant()`): the first already are instants, and the Bomba explodes after
  2 turns on the table, as with Flash (FAQ). The dialog lists them greyed out, so nobody wonders where they are, and the server refuses them.
- **The notice and the log say "como instantánea"**, or the others would wonder why it cost nothing.
- **The symbol is the one printed on the cards.** Not a yellow border, which is a selected card.

### 54. Anillo de los Trucos: which ring it copies
It becomes a ring of another player, without its Ring Power. Before, that was said aloud or in the chat.
- **`Ring.copies`**, public, like the rest of the ring. `copyRing {ring}` changes it, and null is none.
- **The corner shows the copied ring**, with a small Trucos on its edge: its effect is what matters during the game, and a phone has
  no room for a third icon.
- **Choosing and reading are pages of the same dialog**, as in "Ver anillos", not a dialog over another.
- **The copy stays until it is changed**, also if its owner no longer has that ring. The rule says to choose at the beginning of
  each turn, but players only say it when it changes, and the app doesn't enforce when.
- **Its counter goes with the copy** (`counterMax()`): only while it copies Posibilidades, and from zero each time.

### 55. When the server refuses an action
The buttons that can't be used are disabled, but clicks can be faster than the answers (drawing past the last card), or somebody else can be first.
- **A notice that goes away by itself** after 4 seconds (`ErrorNotice`), or with its ✕. It used to stay until the next action, over other buttons.
- **All the texts of `fail()` are in Spanish.** Before, only those that we thought players could see, and that guess was wrong.

## Testing strategy

| Level | Where | Tool | What |
|---|---|---|---|
| Unit | `src/shared/*.test.ts`, `worker/*.test.ts` | Vitest (node) | Reducer, views, protocol, lobby. Most behavior lives here |
| Component | `src/app/*.test.tsx` | Vitest + jsdom + Testing Library | User-visible behavior: "click deck → sends draw" |
| E2E | `e2e/` | Playwright | Two real browsers playing against the real local server |
| Integration (todo) | `worker/` | `@cloudflare/vitest-plugin` | Durable Objects + WebSockets in isolation |

Details and conventions: [`testing.md`](testing.md).

## Glossary

- **Kind**: a card design (`fuego`, `escudo`…). The deck has several copies of some kinds.
- **Card id**: one physical card (`c1`…`c40`, or `c50` in the expansion).
- **Zone**: where a card is: `deck`, `discard`, a player's `hand`, or the `table`.
- **View**: the subset of state one player is allowed to see.
- **Top of deck/discard**: the **end** of the array.
