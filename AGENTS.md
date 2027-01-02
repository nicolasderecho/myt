# AGENTS.md

Guidance for AI coding assistants (and humans) working in this repo. Read
`README.md` for what the project is and `docs/architecture.md` for how and why.

## Start here (new session)
- What's built: `README.md` → "What you can do". Why it's built that way: `docs/architecture.md`.
- Gotchas (the Cloudflare `cf` CLI replaced Wrangler, TS 7 rules, Vite lock), how to
  screenshot the UI, known limitations: **`docs/dev-notes.md`**. Read it before
  touching tooling or config.
- Game rules, card texts and FAQ rulings: `knowledge/` (format in its `README.md`); the expansion is in `knowledge/expansion/`.

## Project in one paragraph
A browser virtual tabletop for the MyT card game (40 cards, 20 kinds; art in
`cartas/`) and its expansion (50 cards, 31 kinds, and 10 rings). React + Vite client; Cloudflare Worker + Durable Objects server
(one `GameRoom` DO per room, one global `Lobby` DO). The server is
authoritative and sends each player a filtered view (hidden hands). It is a
sandbox: it enforces physical card consistency, not the game's rules.

## Goals of the owner
- **Learning project**: favour clear, industry-standard patterns over clever
  ones, and leave short "why" comments on non-obvious decisions. The owner may
  ask a future session to explain how a feature works; keep
  `docs/architecture.md` current so that is possible.
- **Baby steps**: small, verifiable increments. Get it working locally first.
- **Lightweight**: must run on low-end laptops and phones. No game engines or
  WebGL unless clearly justified; plain DOM + CSS.

## How to work here
- **TDD**: write or adjust a failing test first, then implement, then refactor.
  Tests: `*.test.ts(x)` next to the code (Vitest); multiplayer/browser flows in
  `e2e/*.spec.ts` (Playwright). **Read `docs/testing.md` before writing tests.**
- **Bug reports start with a spec**: before fixing, write a unit or E2E test (whichever
  can show the problem) that reproduces the bug and check that it fails. The fix makes it
  pass, and it stays in the suite so the bug can't come back unnoticed.
- Before finishing a change, run: `npm test && npm run typecheck && npm run lint`,
  plus `npm run test:e2e` if UI or server behavior changed.
- Keep game logic **pure** in `src/shared/` (no I/O, no `Math.random`, no
  `Date.now`; inject an `Rng`). `worker/` and React hooks are thin shells.
- New client⇄server messages: add a Zod schema in `src/shared/protocol.ts`;
  never trust client input. Server-only actions (`join`, `leave`) must not be
  in `clientActionSchema`.
- If you change what `play`, `playFromDeck`, `move`, `moveInHand`, `returnPeeked`, `searchDeck`, `stopShowing`, `takeShown`, `changeLifeGems`, `changeCounter`, `pass` or `undo` do, or add a new
  drag, update `src/shared/predict.ts` and its tests too: it repeats that logic in the client.
- A new action needs its text in `describe()` (`src/shared/log.ts`), or `null`. It must only say what everybody can see.
- Anything secret must be stripped in `viewFor()` (`src/shared/view.ts`), with
  a test proving it doesn't leak.
- Components take dependencies via props (`send`, `api`) so they can be tested
  without a network. Query by role, label or alt text in tests (accessible UI).
- Table coordinates are normalized `0..1` and shared by everyone. To put them on a screen, or read them from
  one, use `seenFrom()` (`src/shared/seats.ts`): players at the top see the table turned half way. The top of the deck and discard is the
  **end** of the array.
- After editing `cloudflare.config.ts`, run `npm run types`.
- Card art: originals in `cartas/`; run `npm run cards` to regenerate
  `public/cards/*.webp`. The expansion's originals are in `tabletop/expansion/`, not in git. Do not serve or commit-reference `cartas MyT V3.jpg`
  (25 MB contact sheet).

## Working with the owner
- Explain in English; the owner may ask "how/why was X done". Answer from the code and docs.
- **Commit only when asked.** When splitting work into several commits, make
  each commit pass the full test suite on its own.
- After visual changes, verify with screenshots (recipe in `docs/dev-notes.md`)
  and say plainly what was and wasn't checked.
- When a session learns a new gotcha, add it to `docs/dev-notes.md`; when a
  design decision is made, add it to `docs/architecture.md`.

## Conventions
- Code, identifiers and comments in **English**; **UI text in Spanish** (the
  cards are in Spanish). Card kind ids are the Spanish file names
  (`circulo_proteccion`).
- TypeScript strict. Prefer `type`-only imports where applicable
  (`verbatimModuleSyntax` is on).
- Styles: plain CSS in `src/index.css`, with the shared colors and sizes as variables
  in `:root`. Only one width breakpoint: 640px (phones).
  Before adding another, try `clamp()`, `flex-wrap` or a shorter text; if it is still
  needed, say why in a comment. For new spacing prefer 4, 6, 8, 12 or 16px; leave the
  existing values as they are. Why no framework: `docs/architecture.md` §36.
- Tooling: Vite 8, Vitest 5, TypeScript 7, oxlint, Cloudflare `cf` CLI
  (Wrangler has been superseded; config is `cloudflare.config.ts`).

## Local development
`npm run dev` runs everything locally, including Durable Objects, with no
Cloudflare account. Local DO state persists in `.cloudflare/` (gitignored).
To wipe all rooms, stop the dev server and run `npm run clear-rooms`.

## Roadmap / ideas (not done yet)
- Integration tests for `worker/` with `@cloudflare/vitest-plugin`.
- Try dragging on a real phone, Firefox and Safari (only tested in Chromium).
- Drag table cards back to the hand or onto the discard pile (today: buttons only).
- Smaller ideas: "Cerrar y barajar" in the deck search; show the discard pile's top
  card first (today the oldest is first).
- Optional rules helpers (action points, effects) layered on `applyAction`.
