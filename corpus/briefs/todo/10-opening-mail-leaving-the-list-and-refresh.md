# Brief 10: Opening mail, leaving the list and refresh

After this, opening a message, archiving or deleting a row, switching folders, new mail arriving, a row coming back on Undo and a star all have a short motion, and the layout is exactly as it is.

**Depends on:** my-personal-skills task 53 (its Satchel and Postern section), and [brief 09](../done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md) (it adds `--ease-in` and the pressed-state conventions).

**Builder:** Opus. The row exit has to work with the virtualised list and the optimistic store without disturbing either.

**Before you start:** run `brief-board guide`.

## Context

On 2026-12-02 the owner wrote: "Satchel looks good but kind of plain. Maybe you can inspire from some work of juxtopposed or existing chat apps. I like the functionality and simple tho. Keep the main layout as it is. Improve on interactions transitions and animations. ... Same for postern."

How it behaves today, from the code:

- Opening a message: [openMessage.ts](../../../web/src/list/openMessage.ts) calls `navigate()` ([router.ts](../../../web/src/shell/router.ts)). On a phone, and with the reading pane off, [MainArea.tsx](../../../web/src/shell/MainArea.tsx) swaps the list for the conversation inside one `Island`. With the reading pane to the right or below, `MailSplit` fills the second pane. Both swaps are instant.
- Switching folders: `ListRoute` is keyed on the route without the conversation, so the list remounts instantly.
- Leaving the list: archive, delete and spam call `leaving()` in [ConversationList.tsx](../../../web/src/list/ConversationList.tsx), which updates the store optimistically, so the row disappears and the rows below jump up. The touch swipe ([useListGestures.tsx](../../../web/src/mobile/useListGestures.tsx)) already settles the row off screen over 180 ms before it acts, so only the jump of the rows below is missing there.
- The list is virtualised ([useVirtualRows.ts](../../../web/src/list/useVirtualRows.ts)) with per-row measured heights, so a rendered row's offset comes from the hook, not from flow layout.
- New mail from the live connection and a row restored by Undo both appear instantly. A star toggles by colour.
- Pull to refresh exists with an indicator; the loading skeleton stopped pulsing on 2026-11-13 ([decisions-ui.md](../../wiki/decisions-ui.md)) and no loop returns here.

This is the brief for the list and the reading pane. [Brief 09](../done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md) is the overlays.

## Decisions

All settled. None of them is open.

- **The layout does not change.** Only `opacity` and `transform` move, and the virtualised list's offsets and the store's order are never touched by an animation.
- **This brief overrides** [design.md](../../wiki/design.md)'s motion line the same way brief 09 does; step 1 records it if brief 09 has not.
- **Sources.** Read the Satchel and Postern section of `corpus/wiki/juxtopposed-2026-12.md` in my-personal-skills (task 53). A value there wins inside the range given here. Moments it does not cover keep the apps named. No Figma connector.
- **Tokens and reduced motion.** Timings use `--duration-fast`, `--duration-normal`, `--ease-out` and `--ease-in` (reduced motion zeroes the durations). Anything run from script (the Web Animations API, `document.startViewTransition`) first checks `matchMedia("(prefers-reduced-motion: reduce)")` through one helper in `web/src/lib/motion.ts` and runs the change instantly when it matches. The existing gesture code's own check keeps working.
- **No library.** CSS, the Web Animations API and the View Transitions API, with a no-op fallback where the latter is missing.
- **The moments**, each with the app it is borrowed from:
  1. **Opening a message on a phone** (or with the reading pane off). The conversation slides in from the right over 260 ms `cubic-bezier(0.32, 0.72, 0, 1)` while the list shifts left about 24% and dims; back reverses over 220 ms (Gmail and Hey on a phone). A View Transition around `navigate()`. If wrapping the `popstate` handler misbehaves with Android Chrome's back gesture (a double slide or a blank frame), back stays instant, forward stays animated, and the outcome says so. That is a recorded fallback.
  2. **Opening a message beside the list** (pane right or below). The reading pane crossfades over 140 ms `--ease-out`, no slide (Superhuman, Gmail desktop). The list row's selection keeps its colour fade.
  3. **Folder switch.** The list crossfades over 120 ms (opacity only) when the route's folder or label changes (Superhuman). The skeleton does not animate.
  4. **A row leaves** (keyboard, toolbar, menu, or Undo's reverse). The row's clone collapses: height to 0 and opacity to 0 over 180 ms `--ease-in` while the rows below slide up over 200 ms `--ease-out` (a FLIP with the Web Animations API on their `transform`) (Gmail, Superhuman). The clone is a plain copy placed at the row's offset in the list body, removed when the animation ends. The store and `useVirtualRows` are not asked to wait: the real row is gone at once, as today. The swipe path animates only the rows below, because the row is already off screen.
  5. **A row appears** (new mail at the top, or a row restored by Undo). The new row fades in with `translateY(-8px)` to 0 over 180 ms `--ease-out`, and the rows below slide down by FLIP over 200 ms (Gmail, Hey). Only rows that were not in the previous render animate. The first load, a refresh and a folder switch animate no row.
  6. **A star.** On, the star scales 1 to 1.25 to 1 over 200 ms `--ease-out` and the colour fades; off, the colour fades only (Gmail, Hey).
  7. **Refresh.** The pull indicator's existing behaviour stays. When the refresh finishes the indicator retracts over 160 ms `--ease-out`. No spinner loop is added.
  8. **Not animated, on purpose:** selection and bulk-select checkboxes, the density and reading-pane settings, search suggestions, anything in the sandboxed message frame, and the loading skeleton.
- **If the FLIP cannot be made correct with the virtualised rows** (a row scrolled in from the overscan, a list shorter than the viewport), the animation skips that row rather than guess. A skipped row is correct, only unanimated.
- **Folded unslop rows:** none. The unslop todo's rows are wording; the two files it names here (`ConversationList.tsx` line 655, `Nav.tsx` line 166) are text rows this brief does not touch.

## Files you OWN

- `web/src/lib/motion.ts` and its test (new)
- `web/src/shell/router.ts` (the transition wrapper), `web/src/shell/MainArea.tsx` (the pane keys and the crossfade classes), `web/src/shell/Shell.tsx` only if the wrapper needs it
- `web/src/list/ConversationList.tsx`, `Row.tsx`, `ListRoute.tsx`, `useVirtualRows.ts` (read the offsets; add no behaviour that changes them) and their tests
- `web/src/mobile/useListGestures.tsx` (the rows-below slide after a swipe action; the gesture itself unchanged)
- `web/src/styles/index.css` (view-transition rules and any keyframe)
- the corpus: `wiki/design.md`, `wiki/status.md`, `log.md`

## Files you must NOT touch

- `web/src/components/ui/` and the compose window (brief 09's), `web/src/render/`, `web/src/conversation/MessageFrame.tsx`
- `web/src/actions/` and the stores (the optimistic updates and Undo are not changed), `jmap/`, `vendor/`

## Steps

1. Read the Satchel and Postern section of `corpus/wiki/juxtopposed-2026-12.md`, then `useVirtualRows.ts`, `ConversationList.tsx` (`leaving`, `staying`), `Row.tsx`, `useListGestures.tsx` and the `SETTLE_MS` tests.
2. Add `motion.ts`: `motionOk()` and `withTransition(update)` (View Transition when available and allowed, else `update()` directly) and `flip(rows, update)` helpers.
3. Do the moments in the order above, checking each by hand. For moments 4 and 5, record the rendered rows' positions before and after the store update (by `getBoundingClientRect` on the rows in the list body) and animate only rows that exist in both.
4. Tests: `withTransition` falls back; the helpers do nothing when `motionOk()` is false; moments 4 and 5 skip a row that is new to the DOM in the wrong direction. Light tests only; no `npm run test:e2e`.
5. Hand check, on a desktop browser and on Android Chrome (the owner's phone): open a message on a phone width and beside the list, back, switch folders, archive with the keyboard and with a swipe, delete, Undo, receive new mail (use the dev mail server's seed if running, otherwise say it was not run), star, pull to refresh, with reduced motion on and off. List each as checked in the outcome. Optional: a short recording of the open and the archive.
6. `npm run check:fast` while working and `npm run check` once at the end. Update `wiki/status.md` and add a `log.md` entry.

## Acceptance

- [ ] Each moment 1 to 7 plays as written on Android Chrome and on desktop, and 8 does not animate.
- [ ] The layout is unchanged, the list's scroll position does not jump, and the optimistic archive, delete and Undo behave exactly as before (their existing tests pass unchanged).
- [ ] Where `startViewTransition` is missing or reduced motion is on, every change is instant and works.
- [ ] No animation library and no looping animation was added. The sandboxed message frame is untouched.
- [ ] A list of the moments checked by hand on Android Chrome and on a desktop browser is in the outcome, with the back-gesture result.
- [ ] `npm run check` exits 0 and `bash corpus/lint.sh` passes.

## Owner steps

After the build, from the vps-deploy checkout: `node cli.ts postern deploy` (Postern is static files). Then open mails, archive a few, undo and pull to refresh on an Android phone and say whether it feels right, too much or too little.

## Owner decisions

Asked 2026-12-02 (owner): "Satchel looks good but kind of plain. ... Keep the main layout as it is. Improve on interactions transitions and animations. ... Same for postern." The owner delegated the sources and the moments. The controller's calls: which moments, the durations and easings, the borrowed apps, the ghost-row and FLIP method for the virtualised list, and the back-gesture fallback.
