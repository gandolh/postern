# Brief 12: The idle timeout test runs on fake time, and the composer's imports run one way

After this, the idle timeout test no longer depends on how loaded the machine is, and the composer's modules import
each other in one direction only, so `no-circular` in dependency-cruiser is an error again.

**Depends on:** none.

**Builder:** Sonnet. Two small chores with no UI change.

**Before you start:** run `brief-board guide`.

## Context

Two todos, both captured by earlier runs:

- [The idle timeout test runs on real time](../../todos/the-idle-timeout-test-runs-on-real-time.md). In
  `web/src/auth/SessionProvider.test.tsx`, "signs out after the idle timeout, and input keeps the session alive" sets
  `idleTimeoutMs={400}` and keeps the session alive with a keydown after each real `setTimeout(r, 100)`, eight times.
  On a loaded machine one sleep can run past 400 ms, the session signs out, and the assertion after the loop fails. It
  failed that way in two full checks on 2026-12-03.
- The `.dependency-cruiser.cjs` item of [the rules and flags left lowered for
  now](../../todos/the-rules-and-flags-left-lowered-for-now.md). `no-circular` was a warning since 2026-11-11. Checked
  2026-12-09: `compose.ts` imports `store.ts` and `registry.ts`; `store.ts`, `session.ts` and `shortcuts.ts` import the
  types `ComposeMode` / `ComposeOptions` back from `compose.ts`; `registry.ts` imports the `ComposerStore` type. That
  is the cycle (`compose` → `store` → `compose`, and `compose` → `registry` → `store` → `compose`).

## Decisions

All settled, none open. The controller's calls:

- **The idle timeout test uses fake timers.** It moves to `vi.useFakeTimers({ shouldAdvanceTime: true })` with
  `vi.advanceTimersByTime`. It keeps the session alive with a keydown after each 100 ms step, eight times, then
  advances past the timeout with no input and sees the sign-out. Real timers come back in `afterEach`. Same
  assertions, exact timing. There is no real fail-first here: show it passes under load instead, 20 runs while
  other work holds the CPU, and report the count.
- **The composer's cycle goes.** Shared types and constants move into a leaf module that imports none of the four
  modules (`store`, `session`, `compose`, `registry`). Each module then imports only modules below it. No new
  pattern such as an event bus. Behaviour does not change.
- In `.dependency-cruiser.cjs`, `no-circular` goes back to `error` and the conventions check passes on the whole
  repo. A cycle outside the composer that shows up is listed in the report and broken the same way if it is small
  (under about five files); otherwise stop and report.
- The composer's existing tests (`Composer.test.tsx`, `ConversationDrafts.test.tsx`, `Inline.test.tsx`,
  `store.test.ts`, `recipients.test.ts`) pass unchanged.
- No UI change, no copy change.

## Steps

1. Move `ComposeMode` and `ComposeOptions` from `web/src/composer/compose.ts` into a new leaf
   `web/src/composer/types.ts`. Point `store.ts`, `session.ts` and `shortcuts.ts` at it, and re-export the two types
   from `index.ts` from `./types`.
2. `.dependency-cruiser.cjs`: drop the `no-circular` override so the preset's `error` applies. Run
   `npx depcruise web/src jmap/src`.
3. Move the idle timeout test to fake time as above. Run it 20 times under load and report the count.
4. `npm run check` once at the end; `bash corpus/lint.sh`; status and log lines; the todos updated.

## Files you OWN

- `web/src/composer/{types,compose,store,session,shortcuts,index}.ts`
- `.dependency-cruiser.cjs`
- `web/src/auth/SessionProvider.test.tsx` (that one test)
- the corpus: the two todos, `wiki/status.md`, `log.md`

## Acceptance

- [ ] The idle timeout test passes 20 of 20 runs while the CPU is busy, and the test no longer sleeps in real time.
- [ ] `npx depcruise web/src jmap/src` reports no violations with `no-circular` at `error`.
- [ ] The composer's tests pass unchanged.
- [ ] `npm run check` exits 0 and `bash corpus/lint.sh` passes. End move `ready_for_deploy`.

## Owner steps

- From the vps-deploy checkout: `node cli.ts postern deploy` (web only; the bundle changes with no visible effect, so
  it can wait for the next deploy).

## Outcome (2026-12-09)

Done. `ComposeMode` and `ComposeOptions` moved to the leaf `web/src/composer/types.ts`; `store`, `session` and `shortcuts`
import it there, and `compose` imports `store` and `registry` with nothing importing `compose` back. `no-circular` is the
preset's `error` (the repo's override is gone) and `depcruise` finds no violation in 406 modules; no cycle outside the
composer turned up. The idle timeout test runs on `vi.useFakeTimers({ shouldAdvanceTime: true })`; it passed 20 of 20
runs with four busy loops on the CPU. The composer tests pass unchanged. The todo "the rules and flags left lowered for
now" had only this item, so it is closed too.
