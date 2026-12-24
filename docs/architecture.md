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

1. The landing page lists rooms (`GET /api/rooms`, polled every 3 s) and can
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
seen face up, it can be recognized later by its id when face down. Fine among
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
works on low-end devices.

### 8. Durable Objects with WebSocket Hibernation
A Durable Object is a single-threaded, named instance: all players of a room
reach the same one, so actions are naturally serialized (no race
conditions). Hibernation (`ctx.acceptWebSocket`) lets Cloudflare evict an idle
room from memory while keeping sockets open. For that reason, the state is
saved to storage after every change and restored in the constructor, and
per-socket data (`playerId`) lives in socket *attachments*.

### 9. Identity without accounts
`src/app/identity.ts` stores `{id, name}` in localStorage: a random UUID and a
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
on the game root), so the order doesn't matter. Cards opt in by rendering
`data-zoom-kind`, and only face-up cards do. A face-down card can't be zoomed,
and the client doesn't even know its kind. `blur` resets Alt because Alt+Tab
swallows the keyup. The preview loads a separate 800 px image
(`public/cards/large/`) only on demand, keeping the normal deck light.

### 12. Card images are cropped
The source art includes a black print bleed. `scripts/optimize-cards.mjs`
crops it (a fixed proportion, identical for every card), so the on-screen ratio is
677:977 (`--card-ratio`).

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
- **Card id**: one physical card (`c1`…`c40`).
- **Zone**: where a card is: `deck`, `discard`, a player's `hand`, or the `table`.
- **View**: the subset of state one player is allowed to see.
- **Top of deck/discard**: the **end** of the array.
