---
summary: What an unslop pass would change in Postern's UI text and look, researched 2026-12-01 (brief 08, nothing changed). The words are plain (15 Change, 3 Owner, 20 Keep of 38 findings; no AI vocabulary, no exclamation mark, no emoji, one em dash). The look is clean (detector 1 hit on 315 files, a key cap; 18 judged findings, 17 Keep, 1 Owner, 0 Change). The Change rows wait in the todo for the owner's go.
updated: 2026-12-01
---

# AI tells in Postern's text and look

Research for [brief 08](../briefs/done/08-find-the-ai-tells-in-the-ui-text.md). Nothing outside `corpus/` changed. The 15
Change findings for the words are in [the todo](../todos/unslop-the-ui.md), which waits for the owner's go. Quoted
strings are copied from the source as of 2026-12-01, so they keep its apostrophes (straight or curly) and HTML entities.
Message subjects, bodies and addresses are mail data, not UI text, and no mail data was opened.

## Summary

| Part | Measure | Count |
|---|---|---|
| Words | UI strings read (hand count: each ternary branch and template literal once, seed and test data left out) | about 800 |
| Words | Files | 236 non-test files in `web/src`, `web/index.html`, `web/vite.config.ts` grepped, about 75 read at their string sites; 62 in `jmap/src` grepped, 6 read at message sites |
| Words | Findings | 38: 15 Change, 3 Owner, 20 Keep |
| Words | Change and Owner, by pattern | 11 (one thing, two wordings): 5. 13 (dashes): 3. 14 (colon connector): 3. 29 (passive): 3. 30 (adverb or filler): 2. 17, 19, 23, 27: 1 each. No pattern (a hard-coded number): 1 |
| Look | Files given to the detector (all of kinds it scans) | 315 (108 `.tsx`, 205 `.ts` of which 77 test files across both, 1 `.css`, 1 `.html`) |
| Look | Detector hits, by rule | 1: `border-accent-on-rounded` 1 |
| Look | Judged findings | 18: 0 Change, 17 Keep, 1 Owner |

Postern has little slop. The copy is plain Gmail wording that names a cause and a next step. What exists is small and
clusters in three places: one message worded two ways (undo, retry, "Could not" against "Couldn't", filters off), the
search parser's warnings (colons, passive "was left out") and a few dashes. The look follows the approved reading desk;
the one detector hit is a key cap, and no gradient, glow, eyebrow, bounce or emoji icon exists.

## What was searched

- **Words.** `web/src/`, `web/index.html`, `web/vite.config.ts` (manifest name and description), and in `jmap/src/` the
  messages that reach the screen: `jmap/src/search/parse.ts` (shown in the search notes), `jmap/src/auth/errors.ts`, `errors.ts` and
  `http.ts` (shown raw after `: ${e.message}` in toasts such as `Couldn't empty Trash: ...`, drawn on the board). Not
  searched: tests, comments, the corpus, `web/dist`, and the demo and fixture data (`web/src/actions/fakeMail.ts`,
  `web/src/contacts/fakeContacts.ts`, `web/src/filters/fakeScripts.ts`, `web/src/send/testServer.ts`,
  `web/src/render/hostileFixtures.ts`, `dev/seed/`). The `jmap` throws that never reach a page were left out.
- **Greps.** `—`, `–`, `…`, `“ ” ‘ ’` and the entities `&rsquo; &ldquo; &rdquo; &hellip;`, `!` in strings, emoji ranges,
  the AI vocabulary (the skill's lists plus additionally, crucial, delve, enhance, seamless, robust, leverage, utilize,
  empower, elevate, unlock, journey, vibrant, effortless, powerful, and `just|really|simply|quickly`), the UI phrases
  (`Oops|Whoops|Uh oh|Successfully|Something went wrong|Please |Welcome to|Get started|Let's|Click here`), two-word
  capitalised strings, and the glossary's `_Avoid_` words (folder, thread, junk, preview, flag, tag, alias, editor).
  Matches: one em dash, five en-dash lines, 14 lines with a curly quote literal and 10 with an entity; `Something went
  wrong` 7 times (two on the board's copy); no AI vocabulary, exclamation mark in a string, `Please`, `Oops` or
  `Welcome`. The glossary's "folder" appears once, at `web/src/labels/LabelManager.tsx:85`. The two emoji-range hits are
  the `✓` menu-check glyph in CSS. Then each file was read for puffery, feelings, hedging and passive errors, and every
  thing the interface names was listed with its names.
- **Look.** On 2026-12-01, from the repo root: `node <run folder>/impeccable/scripts/detect.mjs --json web/src
  web/index.html`. Stderr was empty (not degraded); exit 2 came with the one hit. The repo has no impeccable config and
  no `DESIGN.md`, so no ignores loaded. The detector reads `.tsx .jsx .ts .js .css .html`, which are all 315 files here
  (`jmap/` is not a look path). The JSON stayed in the session scratchpad. Then `web/src/styles/index.css` and the main
  components were read against impeccable's product slop test (operate.md) and `design/estate-redesign/` (README, the
  board notes, tokens-map, the critic and the controller's rulings, the twins in `design/estate-redesign/work/postern/twins/`, which hold the
  drawn words).
- **Left out.** Rendered checks (contrast at real sizes, overflow, motion) need a running app.

## The words, before and after

Change findings (all in the todo, with the lines and tests):

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/live/title.ts:4` | `` `Inbox (${unread}) — ${APP_TITLE}` `` (the tab reads "Inbox (3) — Postern") | `` `Inbox (${unread}) · ${APP_TITLE}` `` | 13 |
| `web/src/send/ScheduledRoute.tsx:125` | `<span className="text-text-muted"> – {m.preview}</span>` | `<span className="ml-2 text-text-muted">{m.preview}</span>` | 13 |
| `web/src/invites/InviteCard.tsx:79` | `` `${full.format(start.at)} – ${time.format(end.at)}` `` | `` `${full.format(start.at)} to ${time.format(end.at)}` `` | 13 |
| `web/src/list/ConversationList.tsx:655` | `will be deleted forever. This can't be undone.` | `will be deleted forever. You can't undo this.` | 11 |
| `web/src/labels/LabelManager.tsx:85` | `Labels are folders: the ones you make here show up as folders in your phone's mail app, and the other way round.` | `Labels you make here show up as folders in your phone's mail app, and the other way round.` | 11, 14 |
| `web/src/labels/LabelManager.tsx:63` | `"That didn't work. Try again."` | `"Couldn't change the label. Try again."` | 27 |
| `web/src/shell/Nav.tsx:166` | `Retry` (after `Labels didn't load.`) | `Try again` | 11 |
| `web/src/contacts/ContactsRoute.tsx:75` | `Could not delete: ${e.message}` | `Couldn't delete: ${e.message}` | 11 |
| `web/src/filters/BlockSender.tsx:10` | `"Filters are off while your vacation responder is on."` | `"Your filters are off while the vacation responder is on."` | 11 |
| `web/src/settings/VacationForm.tsx:12` | `"Your filters stop while the vacation responder is on: Stalwart runs one script at a time."` | `"Your filters stop while the vacation responder is on, because Stalwart runs one script at a time."` | 14 |
| `web/src/auth/messages.ts:19` | `"The mail server couldn't sign you in just now. Try again in a moment."` | `"The mail server couldn't sign you in. Try again in a moment."` | 23, 30 |
| `web/src/auth/SignInForm.tsx:117` | `This extra step shows it's really you signing in.` | `This extra step confirms it's you signing in.` | 30 |
| `jmap/src/search/parse.ts:280` | `` `${name}: wants a date like 2026/01/31 or 2026-01-31; it was left out.` `` | `` `${name}: needs a date like 2026/01/31 or 2026-01-31. Postern left it out.` `` | 14, 29 |
| `web/src/settings/GeneralSettings.tsx:37` | `Display settings are kept in this browser.` | `Display settings stay in this browser.` | 29 |
| `web/src/settings/AccountsSettings.tsx:82` | `Your password, 2-step verification and app passwords are managed on the mail server&rsquo;s account page.` | `Manage your password, 2-step verification and app passwords on the mail server&rsquo;s account page.` | 29 |

Why each one:

- **Dashes.** The board dropped the dash joining a subject and its snippet (directions, line 21), so the Scheduled list's
  `–` is drift. The tab title's em dash and the invite's time range were never drawn. The count `1–17 of 2,038` is a
  Keep (below).
- **One failure, two wordings.** Four sites say "You can't undo this" and one says "This can't be undone". Two inline
  errors end in `Retry`; five other places, and the board, say `Try again`. Nine messages say `Could not` where about 60
  say `Couldn't` (ContactsRoute 75, 111, 170; SenderHoverCard 95; AccountsSettings 45; useSaved 31; VacationForm 55;
  FiltersSettings 99). The filters-off sentence has two wordings (BlockSender and VacationForm:121); the proposed one is
  the form `VacationForm.test.tsx:69` already asserts.
- **Glossary.** `Labels are folders` contradicts the glossary (label, never folder). The fact worth keeping is that
  other mail apps show labels as folders, so only that stays.
- **Vague.** `That didn't work` names no action; `Couldn't change the label.` is already the fallback in
  `web/src/labels/labelEdits.ts:94`.
- **The search warnings** (`jmap/src/search/parse.ts:77, 128, 236, 237, 240, 258, 270, 280, 289, 298`) put a semicolon
  after a colon and use a passive with a known actor. The todo has every line.

Keep rows (each with its reason):

| File and line | Text | Reason |
|---|---|---|
| `web/src/conversation/ConversationView.tsx:101` and four more | `Something went wrong on the way. Try again in a moment.` | Drawn word for word on the States strip; it sits under a title that names what failed (patterns 25, 27) |
| `web/src/send/errors.ts:69`, `web/src/auth/messages.ts:23` | `Something went wrong while sending. Press Send to try again.` | The last fallback after every known cause; it names the action and the next step, and has no cause to name |
| `web/src/list/ConversationList.tsx:502` | `1–17 of 2,038` | Drawn; the board notes call it "the app's en dash" and Gmail's format for a range of counts |
| `web/src/actions/runner.ts:101-156`, `web/src/actions/spam.ts:51-67`, `web/src/actions/snooze.ts:66-78` | `Conversation archived.`, `3 conversations archived.`, `Couldn't archive the conversation.` | Plain done and failed lines built from a count and a noun; the passive has an obvious actor |
| `web/src/composer/ComposeForm.tsx:483-485` | `Discard this draft?` / `The draft will be deleted. You can't undo this.` | Drawn on the board (the apostrophe is the owner call) |
| `web/src/auth/messages.ts:10-22`, `web/src/send/errors.ts:24-88` | Sign-in and send errors | Each names the cause and the next step |
| `web/src/conversation/ConversationView.tsx:83`, `web/src/shell/MainArea.tsx:93` | `It may have been deleted forever.` | A hedge the app cannot avoid: it cannot tell why the item is gone (24) |
| `web/src/conversation/MessageBody.tsx:96` | `Check links before you click` | A security notice that names the action |
| `web/src/filters/FiltersSettings.tsx:118,150,172,277,309` | Filter, block and spam help | Each states what the app does; no feeling words |
| `web/src/keys/shortcuts.ts:49-106` | `Go to Inbox`, `Compose a new message`, `Report spam (Not spam in Spam)` | Gmail's own descriptions |
| `web/src/list/Toolbar.tsx:60-75`, `web/src/filters/describe.ts:23-32` | Archive, Snooze, Mark as read, Star it, Delete it, Forward it to | Gmail's words on purpose (the brief's ruling) |
| `Loading…`, `Signing you in…`, `Checking…`, `Reconnecting…` and eight more | Waits | Each names a real wait; `Snooze until…` (`web/src/snooze/SnoozeMenu.tsx:53`) heads the menu that follows |
| `web/index.html:9`, `web/vite.config.ts:63` | `Postern, a webmail client for Stalwart.` | Says what the app is |
| `web/src/sw/notify.ts:98`, `web/src/notify/show.ts:32,39` | `New mail in Postern`, `${messages.length} new messages`, `Unknown sender` | Plain notices |
| `web/src/send/ScheduledRoute.tsx:99`, `web/src/contacts/ContactsRoute.tsx:122` | Empty states | Each says what to do next |
| `web/src/filters/FiltersSettings.tsx:189,193` | `Matches:` and `Do this:` | A label and its value, not a bold lead-in |
| `web/src/settings/GeneralSettings.tsx:57,85` | `Conversation view: group replies into one row` | Gmail's setting name with a gloss |
| aria labels | `Conversation actions`, `Show trimmed content`, `Poster`-style names | Short, one name for one thing |

## The look, before and after

The detector had one hit; the rest are hand-read.

| File and line | What is there | Verdict | Rule or test point |
|---|---|---|---|
| `web/src/keys/HelpSheet.tsx:95` | `<kbd>` with `border-b-2` (the detector's one hit) | Keep: a key cap's lower edge on a small radius, not a card accent | `border-accent-on-rounded`, false positive |
| `web/src/list/Row.tsx:175` | `data-open:shadow-[inset_3px_0_0_var(--color-accent)]` on the open row | Keep: drawn; the critique ruled `side-tab` on the open row (the bar ties it to the pane) | Side stripe, ruled |
| `web/src/conversation/ConversationView.tsx:170` | A 3 px rule on the reader's head band | Keep: drawn (board notes, tokens-map line 27) | Side stripe, drawn |
| `web/src/search/SearchBox.tsx:223` | `aria-selected:shadow-[inset_2px_0_0_var(--color-accent)]` on the active suggestion | Owner (below) | Side stripe |
| `web/src/components/ui/Menu.tsx:79` (`shadow-md`), `ConfirmDialog.tsx:36` (`shadow-lg`), `ShowOriginal.tsx:42` and others | `border border-border` with `shadow-md` or `shadow-lg` on floating surfaces | Keep: the critique dismissed the thin-border rule, floating layers need the lift; islands (`MainArea.tsx:21`) are drawn at `shadow-sm` | Border and wide shadow |
| `web/src/list/Row.tsx:232,310`, `web/src/conversation/MessageCard.tsx:142,154` | `mask-image:linear-gradient` on a name or snippet | Keep: ruling 1, text fades at the edge instead of an ellipsis; no gradient colour on text | Gradient text, not matched |
| `web/src/conversation/MessageBody.tsx:237` | `border-l-2` on quoted text | Keep: a quotation's left border | Side stripe, other job |
| `web/src/shell/states.tsx:17-24` | A 40 px line icon over the empty-state title | Keep: a bare icon with no tile; the board draws the empty state | Icon tile over heading |
| `web/src/auth/SignInPage.tsx:34`, `SessionExpiredDialog.tsx:14` | A bordered `shadow-sm` card holding the sign-in form | Keep: the standard sign-in form, which a Gmail user trusts at once | Invented affordance, not found |
| `web/src/styles/index.css:103-128` | `compose-in`, `pop`, `toast-in`: a fade and a short translate on `cubic-bezier(0.16, 1, 0.3, 1)` | Keep: no bounce or elastic, and `index.css:311` has a reduced-motion block | Gratuitous motion, not found |

Other Keeps (same reasons, one line each): `SearchBox.tsx:208` (the small uppercase group heads `Recent searches`, `Labels`,
`People` are set in CSS, not typed capitals), `ComposeForm.tsx:334` (the split Send button's divider), `ComposeForm.tsx:362,410`
(`content-['✓']` marks the selected menu item; not an emoji), `MessageBody.tsx:94,187` (a small icon beside a notice),
`shell/states.tsx:37` (the skeleton is still: the board's open question, answered by the approval), `Nav.tsx:119` (the
Compose pill, drawn), `index.css:67` (Atkinson Hyperlegible, kept by the board for telling lookalike addresses apart).

Searched and not found: gradient text, the purple-to-blue palette (the accent is a patina green), glows or halos,
eyebrow chips, numbered section labels, bounce or pulse, all-caps body text, emoji used as icons (all icons are Lucide),
and one control styled three ways (`inputClass` and `Button` are shared).

## Owner calls

1. **Curly quotes** (estate-wide call). The board drew curly marks (`Couldn’t send the message. It’s saved in Drafts.`),
   but the code is Lantern's opposite: about 160 straight-apostrophe lines in 45 files against 24 curly lines in 14 files
   (14 literals, 10 `&rsquo;`/`&ldquo;` entities), counted in UI strings only. Straight double quotes wrap names in
   about 55 lines (`Label "${name}" added.`) beside `“${failed.name}”` in seven. Two strings show both: `Doesn’t have`
   (`web/src/search/AdvancedSearch.tsx:91`, asserted at `web/src/search/search.test.tsx:137`) against `Doesn't have`
   (`web/src/filters/FilterEditor.tsx:175`), and `jmap/src/search/parse.ts:332` (`There's no label called “${v}”.`).
   Recommend keep (the approved board chose them), and give each string one form whichever way the call goes.
2. **`New Message` in title case** (`web/src/composer/ComposerWindow.tsx:12`; pattern 17). It is drawn, and it is
   Gmail's own composer title. Keep it, or write `New message` (moves `web/src/composer/Composer.test.tsx:49,114,190`).
   Recommend keep: Gmail's word, on the board.
3. **`Wait a minute`** (`web/src/auth/messages.ts:13`). The server sends a retry-after value that `SignInError` carries
   as `retryAfter` (`jmap/src/auth/protocol.ts:43`), and the message ignores it. Keep the fixed minute, or say the real
   seconds when known. Recommend the real seconds: the number is the server's, not Postern's.
4. **Active suggestion's 2 px stripe** (look; `SearchBox.tsx:223`). It copies the approved open-row bar but was never
   drawn. Keep it, or drop it and rely on the `bg-hover` tint. Recommend keep: the stripe is the only non-colour cue for
   the active option.

Found while reading (no pattern, outside the counts): spelling mixes US and UK. `Minimise` (`ComposerWindow.tsx:124`,
the board's twin draws `Minimize`), `Colour` (`LabelManager.tsx:114,178`) and `This event was cancelled`
(`InviteCard.tsx:188`) beside `Gray` (`LabelManager.tsx:39`), `Send canceled` (`composer/store.ts:521`) and `Organizer`
(`InviteCard.tsx:212`). `Remove formatting` (`composer/editor/Editor.tsx:419`) is `Clear formatting` on the board.
Both strings date from 2026-10-20, before the board, so the twin diverged and this is no drift. `Minimise` is asserted at
`Composer.test.tsx:203`, `Colour of Work` at `LabelManager.test.tsx:53`.

## What the pass would do

- **Files.** `web/src/live/title.ts`, `web/src/send/ScheduledRoute.tsx`, `web/src/invites/InviteCard.tsx`, `web/src/list/ConversationList.tsx`,
  `web/src/labels/LabelManager.tsx`, `web/src/shell/Nav.tsx`, `web/src/contacts/ContactsRoute.tsx`, `web/src/contacts/SenderHoverCard.tsx`,
  `web/src/filters/BlockSender.tsx`, `web/src/filters/FiltersSettings.tsx`, `web/src/settings/VacationForm.tsx`, `web/src/settings/AccountsSettings.tsx`,
  `web/src/settings/GeneralSettings.tsx`, `web/src/settings/useSaved.tsx`, `web/src/auth/messages.ts`, `web/src/auth/SignInForm.tsx` and
  `jmap/src/search/parse.ts`. The owner calls add their own files.
- **Tests that move.** `web/src/live/title.test.ts:7,32`; `web/src/send/ScheduledRoute.test.tsx:64,65`;
  `web/src/filters/BlockSender.test.tsx:121` and `FiltersSettings.test.tsx:165` (the filters-off sentence);
  `web/src/settings/settings.test.tsx:197` (`Could not save: nope`). `SessionProvider.test.tsx:227` still passes.
  `jmap/test/unit/search.test.ts` and `search.test.tsx:185` assert only fragments the rows keep. No e2e spec asserts
  these strings.
- **Deploy.** Web only: `node cli.ts postern deploy` from vps-deploy (static files; Postern has no server of its own).
- **Size.** Sonnet, two commits: the words, with their tests, then (if asked) the look call. `npm run check` once at the
  end.
