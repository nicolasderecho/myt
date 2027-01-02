# Testing guide

How tests are organized in this repo, and how to write new ones. We work
test-first (TDD): write a failing spec, make it pass, refactor.

## The test pyramid here

| Level | Location & naming | Runner | Speed | Use it for |
|---|---|---|---|---|
| **Unit** | next to the code: `src/shared/foo.test.ts`, `worker/foo.test.ts` | Vitest (node) | ms | Game rules, views, protocol validation, any pure logic. **Most tests go here.** |
| **Component** | next to the code: `src/app/Foo.test.tsx` | Vitest + jsdom + Testing Library | ms | What a user sees and which action a click sends, with no network |
| **End-to-end** | `e2e/*.spec.ts` (helpers in `e2e/support/`) | Playwright | seconds | Real browsers + real server: multiplayer flows, sync between players, drag, reload |

**Naming rule:** `*.test.ts(x)` = Vitest, `*.spec.ts` in `e2e/` = Playwright.
Each runner only looks at its own files.

Unit and component tests sit **next to the file they test** (the norm in the
Vite/React ecosystem: easy to find, short imports, they move with the code).
E2E tests live in their own top-level folder because they test the whole app,
not one file.

## Commands

```bash
npm run test:watch      # Vitest in watch mode: keep it open while doing TDD
npm test                # Vitest once (unit + component)
npm run test:coverage   # + coverage report in coverage/
npm run test:e2e        # Playwright: starts its own server on :5174, desktop + mobile
npm run test:e2e:ui     # Playwright UI mode: watch tests run, time-travel debugging
npx playwright test e2e/table.spec.ts --project=desktop --headed   # one file, visible browser
npx playwright show-trace test-results/<test>/trace.zip           # inspect a failure
```

First time only: `npx playwright install chromium`.

## On GitHub (CI)
`.github/workflows/ci.yml` runs everything on each push to any branch: unit tests, types and lint in one job, and the browser tests shared
out among 4 machines. To know before it reaches `main`, push a branch and merge it when it is green. It doesn't deploy, and `npm run deploy`
doesn't look at it. There a browser test is tried up to 3 times: one that needed it is listed as "flaky", and is worth fixing. If one fails,
its trace is in the "Artifacts" of the run.

## Where should my new test go?

1. **Changing game behavior** (a new action, a rule, what a player can see)?
   Start with a unit test in `src/shared/game.test.ts` / `view.test.ts`.
   If the network protocol changes, add a case to `protocol.test.ts`.
2. **New UI control or interaction?** A component test in
   `src/app/<Component>.test.tsx`: render with a fake `view` and a `vi.fn()`
   `send`, click like a user, and assert on the action sent.
3. **Does it involve two players, the real server, reloads, or real pointer
   dragging?** Add an E2E spec. Keep these few and focused on flows; don't
   re-test every rule here.

## Conventions

- **Query like a user**: `getByRole`, `getByLabelText`, `getByAltText`.
  Avoid CSS selectors and test ids. If something is hard to select by role or
  label, the UI is probably not accessible enough: fix the UI. (This is how we
  found table cards weren't keyboard-accessible.)
- **Deterministic randomness**: game logic takes an `Rng`. In tests use
  `createRng(seed)`, never `Math.random`.
- **Unit tests use the public API** (`applyAction`, `viewFor`), not internals.
- **Every secret needs a leak test**: if a view hides something, assert it is
  absent from the serialized view (`JSON.stringify(view)`).
- **Parametrize similar cases** with `it.each([...])` (Vitest) or a `for`
  loop around `test()` (Playwright) instead of copy-pasting.

### E2E specifics
- **Page Object**: `e2e/support/player.ts` wraps one player (own browser
  context = own localStorage = own identity). Specs read like user stories:
  `await ana.start(); await expect(bob.hand).toHaveCount(3)`. If the UI changes,
  fix the selector once, in the page object.
- **Unique names per test** (`Ana 0x7k2`): tests run in parallel against one
  server and share the lobby.
- **Fresh server state**: `playwright.config.ts` starts Vite with `E2E=1`,
  which makes Durable Objects in-memory (see `vite.config.ts`). Your own
  `npm run dev` (port 5173, on-disk state) is unaffected and can run at
  the same time.
- **Never sleep**: use web-first assertions (`await expect(locator)...`,
  `expect.poll`) which retry until the UI catches up with the server.
- Two projects run every spec: `desktop` (Desktop Chrome) and `mobile`
  (Pixel 7 emulation).

## Known gaps (TODO)
- `worker/` Durable Object glue is covered by E2E only. Could add
  integration tests with `@cloudflare/vitest-plugin`.
- Dragging is tested in Chromium only (mouse and emulated touch), not on real phones,
  Firefox or Safari.
