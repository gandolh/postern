# Brief 11: Every dialog leaves as it enters

After this, every dialog in the app (confirmations, Show original, the composer's questions, Schedule send, Snooze,
Session expired) plays the same short exit the shortcuts sheet does, instead of vanishing on close.

**Depends on:** [brief 09](../done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md) (the dialog motion
and its tokens).

**Builder:** Sonnet. A mechanical change at each call site, with one trap spelled out below.

**Before you start:** run `brief-board guide`.

## Context

Brief 09 (2026-12-03) gave `Modal` (`web/src/components/ui/Modal.tsx`) an enter (200 ms `--ease-out`) and an exit
(120 ms `--ease-in`) through Base UI's `data-starting-style` / `data-ending-style`. The exit can only play while the
dialog stays mounted with `open={false}`. Only the shortcuts sheet (`web/src/keys/HelpSheet.tsx`) does that. Every
other dialog is mounted by its parent only while it is open, so closing unmounts it at once and only the enter plays.
Brief 09's Acceptance asked for both, so this brief finishes it.

The dialogs and where they are mounted (counted 2026-12-03):

- `ConfirmDialog`: `contacts/ContactsRoute.tsx`, `settings/VacationForm.tsx`, `filters/BlockSender.tsx`,
  `conversation/ConversationView.tsx`, `list/ConversationList.tsx`, `filters/FiltersSettings.tsx`
- `ShowOriginal`: `conversation/ConversationView.tsx` (`{original ? <ShowOriginal message={original} …/> : null}`)
- `Question` (four) and `ScheduleDialog`: `composer/ComposeForm.tsx`
- `SessionExpiredDialog`: `auth/SessionProvider.tsx`
- `SnoozeMenu`'s dialog: `snooze/SnoozeMenu.tsx`, mounted from `list/Toolbar.tsx`

`ImageViewer` passes `still` and stays unanimated, as brief 09 decided.

## Decisions

All settled. None of them is open.

- **Each dialog stays mounted and takes `open`.** The parent renders it unconditionally and passes `open={…}` instead
  of mounting it on a condition. Base UI unmounts the popup itself after the exit.
- **The trap: content that reads cleared state.** Where the parent clears what the dialog shows when it closes
  (`setOriginal(null)`, a pending confirmation's target set to null), the dialog would render empty, or throw, during
  its 120 ms exit. Keep the last non-null value for the exit with one small shared hook (for example
  `useLastPresent(value)` next to `Modal`), so the closing dialog still shows what it showed. Don't delay clearing
  the parent's state.
- **Closing behaves as before.** `onClose` runs when it does today, focus returns where it does today, and Escape and
  Undo behave as before. No dialog's content, size or position changes.
- **Reduced motion.** The tokens already go to 0, so the dialog disappears at once. Nothing to add.
- **`SessionExpiredDialog`** keeps whatever its provider does after close (a redirect may unmount the whole tree).
  If the exit can't play there, say so in the outcome; don't add a delay.

## Files you OWN

- the dialog components listed above and their call sites listed above (the mounting and `open` only)
- `web/src/components/ui/Modal.tsx` (only if the hook lives there) and a test for the hook
- the corpus: `wiki/overlays.md` ("Motion"), `wiki/status.md`, `log.md`

## Files you must NOT touch

- `web/src/components/ui/motion.ts` and the tokens in `web/src/styles/index.css` (brief 09's)
- `web/src/mobile/`, the list's row motion (brief 10's), `server/`

## Steps

1. A test for the hook: it returns the value while present and the last present value after it goes null.
2. Convert each call site, one dialog at a time, running that dialog's existing tests after each.
3. Hand check in desktop Chromium at 1280×800 and 390×844 with touch emulation, reduced motion off and on (brief
   09's script, `motion-check.desk.ts`, in the session scratchpad if it still exists; otherwise rebuild it): open and
   close each dialog by its button, by Escape and, where allowed, by the backdrop; read the exit's duration from
   `getAnimations()`; check that a closing dialog never shows empty content.
4. `npm run check` once at the end; `bash corpus/lint.sh`; status and log lines.

## Acceptance

- [ ] Every dialog listed plays the 120 ms `--ease-in` exit on close, by button, Escape and backdrop, checked in the
      browser; with reduced motion on, it disappears at once.
- [ ] No closing dialog shows empty or changed content during its exit; the hook's test passes.
- [ ] `onClose`, focus return, Escape and Undo behave as before; the existing tests pass unchanged.
- [ ] `npm run check` exits 0 and `bash corpus/lint.sh` passes. End move `ready_for_deploy`.

## Owner steps

- From the vps-deploy checkout: `node cli.ts postern deploy` (web only; it can ship with briefs 09 and 10).

## Owner decisions

- Asked 2026-12-02 (owner) for postern: improve interactions, transitions and animations, keeping the layout.
- Controller's call (2026-12-03): brief 09's "each dialog enters and leaves" holds for every dialog, so the dialogs
  stay mounted; the last-value hook is how their content survives the exit.

## Outcome (2026-12-03)

Every dialog stays mounted and takes `open`; the 120 ms `--ease-in` exit plays on close. `useLastPresent`
(`web/src/components/ui/useLastPresent.ts`, with a test) keeps the last value for the exit at the sites whose parent
clears it on close: Show original, the Block sender confirmation, the contact delete, Empty Trash or Spam, and the
list's Delete forever. The other confirmations only gained `open`. The brief counted thirteen sites; there are fourteen
(`filters/EmptyLabelButton.tsx` also mounts a `ConfirmDialog`).

**Checked in desktop Chromium at 1280x800 and 390x844 with touch, reduced motion off and on** (the desk stub): Show
original (button, Escape, backdrop), Block sender (`ConfirmDialog`: Cancel, Escape), the composer's discard `Question`
and Schedule send (Cancel, Escape). With motion, the popup carried `data-ending-style`, opacity and scale ran 120 ms on
`cubic-bezier(0.7, 0, 0.84, 0)`, the text during the exit equalled the text while open, and the popup was gone after;
focus returned to the opener. With reduced motion the dialog was gone at once.

**Checked later the same day** (same setup, motion on and off): the Snooze dialog from the list toolbar (Cancel and Escape play the 120 ms `--ease-in` exit with the text unchanged; it does not close on a backdrop press, as before; reopened after a typed past date and its error it starts fresh at the default date with no error) and Empty Trash (`EmptyLabelButton`: Cancel, reopen, confirm; the exit plays, the text stays, and `Email/set` destroy is sent). Confirming a snooze sends the same `Mailbox/set` request as the code before this brief, and the desk stub answers it with `created: null`, so the toast reads "Couldn't snooze" with and without this change; the snooze itself is not shown applying.

**Not checked in a browser:** the contact, filter, vacation and Delete forever confirmations
(same `ConfirmDialog` component, covered by the existing tests), the three other composer questions, and the session
expired dialog (the stub cannot expire a session; it stays in the signed-in tree, so it leaves when the session
recovers, and no exit plays when the user signs out and the tree unmounts).

**Differences from the brief.**
- `ScheduleDialog` and `SnoozeDialog` hold form state set at mount (the opening time, the typed date and time, an
  error). They mount on their first opening and are keyed by an opening counter, so each opening starts fresh and the
  dialog stays mounted afterwards. `ShowOriginal` is keyed by message id for the same reason.
- Those dialogs, `ShowOriginal`, and the confirmations with content derived from state (`ConversationList`,
  `EmptyLabelButton`, `BlockSender`) are first mounted on their first opening, then stay. The brief's "render
  unconditionally" holds for the rest.
