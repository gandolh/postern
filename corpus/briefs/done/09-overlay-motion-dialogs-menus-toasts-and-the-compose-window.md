# Brief 09: Overlay motion: dialogs, menus, toasts and the compose window

After this, every overlay in Postern enters and leaves with a short motion that matches the one the navigation drawer already has, and the layout and the overlays' behaviour are unchanged.

**Depends on:** my-personal-skills task 53 (its Satchel and Postern section).

**Builder:** Sonnet. The overlays are Base UI wrappers with start and end states; each moment is a few classes.

**Before you start:** run `brief-board guide`.

## Context

On 2026-12-02 the owner wrote: "Satchel looks good but kind of plain. Maybe you can inspire from some work of juxtopposed or existing chat apps. I like the functionality and simple tho. Keep the main layout as it is. Improve on interactions transitions and animations. ... Same for postern."

Today's motion in Postern, from the code ([index.css](../../../web/src/styles/index.css) and the wrappers in [components/ui/](../../../web/src/components/ui/)):

- Tokens: `--duration-fast: 120ms`, `--duration-normal: 200ms` and `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`. A `prefers-reduced-motion` block sets both durations to 0, so anything on the tokens is already covered.
- Keyframes `compose-in` (the compose window enters, translating up 0.75 rem), `pop` (defined as `--animate-pop`, used by the account menu) and `toast-in` (the toast rises 0.5 rem).
- The navigation drawer ([NavDrawer.tsx](../../../web/src/components/ui/NavDrawer.tsx)) already uses Base UI's `data-starting-style` and `data-ending-style` for its enter and exit, including the backdrop. It is the model for this brief.
- No enter or exit at all: [Modal.tsx](../../../web/src/components/ui/Modal.tsx) and its confirm dialogs, [Menu.tsx](../../../web/src/components/ui/Menu.tsx), [Popover.tsx](../../../web/src/components/ui/Popover.tsx), the toast's exit, and the compose window's close and minimise.

This is the brief for overlays. [Brief 10](../todo/10-opening-mail-leaving-the-list-and-refresh.md) is the list, the reading pane and the rows. Premise check: the app has swipe gestures and a pull-to-refresh already (`useListGestures.tsx`); this brief leaves them alone.

## Decisions

All settled. None of them is open.

- **The layout does not change.** Only `opacity` and `transform` move. No overlay changes its position, size or content.
- **This brief overrides** [design.md](../../wiki/design.md)'s line "Motion: short and functional (composer open, toast); none under `prefers-reduced-motion`" only by widening the list of moments; the principle (short, functional, none under reduced motion) stays. Step 1 records it.
- **Sources.** Read the Satchel and Postern section of `corpus/wiki/juxtopposed-2026-12.md` in my-personal-skills (task 53). A value there wins inside the range given here. A moment it does not cover keeps the app named. No Figma connector.
- **Tokens only.** New timings use `--duration-fast`, `--duration-normal` and `--ease-out`, and one new token `--ease-in: cubic-bezier(0.7, 0, 0.84, 0)` for exits. Reduced motion then comes for free.
- **No library.** CSS and Base UI's `data-starting-style` and `data-ending-style` (the drawer's pattern). The wrappers' `className` strings gain the classes, so the `check-base-ui` rules (overlays only through the wrappers) keep passing.
- **The moments**, each with the app it is borrowed from:
  1. **Dialogs** (Modal, ConfirmDialog, the session-expired dialog). The popup enters with opacity 0 to 1 and `scale(0.97)` to 1 over `--duration-normal` (200 ms), `--ease-out`, and leaves over `--duration-fast` (120 ms), `--ease-in`. The backdrop fades with the same durations (Gmail, Superhuman).
  2. **Menus and popovers** (account menu, the toolbar and message menus, the label menu). They enter with opacity 0 to 1 and `scale(0.96)` from the anchor side (the transform origin is Base UI's `--transform-origin`), 140 ms `--ease-out`, and leave in 100 ms `--ease-in` (Gmail, Slack). The existing `pop` keyframe on the account menu moves to the same rule so every menu matches.
  3. **Toasts.** The toast keeps its 200 ms rise. It gains an exit: opacity to 0 and `translateY(0.5rem)` over 160 ms `--ease-in` (Gmail's "Conversation archived. Undo"). When a new toast replaces the one showing (`limit={1}`), the old one's exit and the new one's rise overlap with no gap. The Undo action and the F6 focus behaviour are unchanged.
  4. **The compose window** (docked). It keeps `compose-in` for opening. Closing and minimising gain an exit: `translateY(0.75rem)` and opacity to 0 over 160 ms `--ease-in` before the window unmounts (Gmail). The minimise and restore of the body (`hidden={minimised}`) stay instant.
  5. **Controls.** The Compose button and icon buttons get a pressed state: `scale(0.97)` for 90 ms (Gmail, Hey). Their colour fades stay as they are.
  6. **Not animated, on purpose:** the navigation drawer (already done), the loading skeleton (it stopped pulsing on 2026-11-13, [decisions-ui.md](../../wiki/decisions-ui.md), and no loop comes back here), the image viewer, tooltips, and anything rendered inside the sandboxed message frame.
- **Folded unslop rows:** none. The unslop todo's rows are wording; none of these wrappers is a row's subject.

## Files you OWN

- `web/src/styles/index.css` (the new token and keyframes)
- `web/src/components/ui/Modal.tsx`, `ConfirmDialog.tsx`, `Menu.tsx`, `Popover.tsx`, `Toast.tsx`, `Button.tsx` (pressed state) and their tests
- `web/src/shell/AccountMenu.tsx`, `IconButton.tsx`
- `web/src/composer/ComposerWindow.tsx`, `ComposerHost.tsx` (the exit only) and their tests
- the corpus: `wiki/design.md`, `wiki/overlays.md`, `wiki/status.md`, `log.md`

## Files you must NOT touch

- `web/src/render/`, `web/src/conversation/MessageFrame.tsx` (the sandboxed frame and its CSP)
- `web/src/list/`, `web/src/mobile/`, `web/src/shell/MainArea.tsx` (brief 10's)
- `jmap/`, `vendor/`

## Steps

1. Read the Satchel and Postern section of `corpus/wiki/juxtopposed-2026-12.md`, then `overlays.md`, `NavDrawer.tsx` and `index.css`. Record the widening of the motion line in `design.md` with today's date.
2. Add `--ease-in` and the shared class strings (one helper per overlay kind, not repeated strings).
3. Do the moments in the order above. A Base UI popup unmounts after its exit finishes; check that focus return, Escape and the toast's Dismiss still behave (the existing tests cover them).
4. The compose window's exit: keep the window mounted for 160 ms after close with a `data-closing` state, then unmount. The draft is saved and the window's state machine is unchanged.
5. Tests: the wrappers still pass their existing tests. Add tests that the exit state keeps the window mounted and then removes it, and that no class sets a duration outside the tokens. Light tests only; no `npm run test:e2e`.
6. Hand check, on a desktop browser and on Android Chrome (the owner's phone): open and close a dialog, a menu and a popover, trigger an archive toast and Undo, replace one toast with another, open, minimise and close the compose window, with reduced motion on and off. List each as checked in the outcome. Optional: a short recording.
7. `npm run check:fast` while working and `npm run check` once at the end. Update `wiki/overlays.md`, `wiki/status.md` and `log.md`.

## Acceptance

- [ ] Dialogs, menus, popovers, toasts and the compose window each enter and leave as named, with the durations and easings in Decisions.
- [ ] No layout moved or resized, and focus return, Escape, Undo and F6 behave as before.
- [ ] With reduced motion on, every overlay appears and disappears at once.
- [ ] No animation library was added, and no loop was added. The sandboxed message frame is untouched.
- [ ] A list of the moments checked by hand on Android Chrome and on a desktop browser is in the outcome.
- [ ] `npm run check` exits 0 and `bash corpus/lint.sh` passes.

## Owner steps

After the build, from the vps-deploy checkout: `node cli.ts postern deploy` (Postern is static files). Then archive a mail, undo it, open a menu and compose a message on an Android phone and say whether it feels right, too much or too little.

## Owner decisions

Asked 2026-12-02 (owner): "Satchel looks good but kind of plain. ... Keep the main layout as it is. Improve on interactions transitions and animations. ... Same for postern." The owner delegated the sources and the moments. The controller's calls: which overlay moments, the durations and easings, the borrowed apps, and the split into overlays here and the list in brief 10.

## Outcome (2026-12-03)

Built in `c14ae42`. Tokens `--ease-in`, `--duration-press` (90 ms), `--duration-menu-in` (140), `--duration-menu-out` (100) and `--duration-exit` (160) are in `index.css`, zeroed under reduced motion; the class strings are in `web/src/components/ui/motion.ts`. The `pop` and `toast-in` keyframes are gone. Details in [overlays.md](../../wiki/overlays.md), "Motion".

**Checked by hand** in desktop Chromium at 1280x800 and at 390x844 with touch, reduced motion off and on, reading each duration and easing from `getAnimations()` and computed style on the running page (stub desk, no mail server): dialog (the shortcuts sheet) in 200 ms and out 120 ms, popup and backdrop; menu (More) in 140 and out 100; popovers (account, labels) in 140 and out 100, focus back on the trigger; toast in 200, out on Undo 160, a second toast replacing the first with the two boxes overlapping; compose window in (`compose-in`, 200), minimise and restore (no ghost, instant), close (inert copy fades 160 ms and is gone after); press on the nav Compose button, an icon button and a text button (scale 0.97, 90 ms, colour fades still 120 ms). With reduced motion on, none of them ran an animation or a transition. The phone had no account popover or nav Compose button in that layout, so those were checked on desktop only. **Not checked:** Android Chrome (an owner step after the deploy).

**Differences from the brief.**
- Most callers render a `Modal` conditionally, so the dialog exit runs only where the opener keeps it mounted (the shortcuts sheet does); elsewhere closing unmounts at once. Keeping them mounted would change when `onClose` takes effect.
- The compose window leaves as an inert copy of its `<dialog>` (`leaveAnimated`), not a mounted window with `data-closing`: the store removes and disposes the session synchronously. A full-screen window and reduced motion skip it. Minimising keeps the window, so it has no exit.
- `Modal` gained `still` and `ImageViewer.tsx` uses it (the viewer is not animated). `shell/Nav.tsx` got the pressed state on its Compose button. The phone's Compose button in `mobile/ComposeButton.tsx` is brief 10's folder and has none yet.
- Menus and popovers share one class string, so the search box's popover animates like the others.
