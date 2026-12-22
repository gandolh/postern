# Log

## 2026-10-09 — bootstrap | Postern: a Gmail-like webmail on Stalwart

The owner asked for their own webmail, "similar as feature and aspect to
Gmail". It is a new project, saved locally; the owner creates the remote repo
later.

Owner calls: the name is Postern, and it is served at `/webmail`, on
the apex rather than `mail.<domain>`.

Researched against the Stalwart 0.16 source the same day:

- Stalwart serves JMAP: mail, submission, vacation responder, Sieve, contacts,
  calendars, quota, blob and push.
- A browser app can sign in with OAuth plus PKCE, including the TOTP step.
- JMAP push (`/jmap/eventsource`, `/jmap/ws`) accepts only an `Authorization`
  header. The browser's `EventSource` and `WebSocket` cannot send one.

Seeded the wiki (overview, architecture, decisions, security, gmail-on-jmap,
design, glossary, status, open questions), filed briefs 01-18, and captured
four later features as todos.

## [2026-10-20] done | Brief 01: the workspaces

npm workspaces `jmap` and `web` on Satchel's pinned versions, with `check`,
`build`, `dev`, `lint`, `test` and `typecheck` scripts. Vite builds to
`web/dist` with base `/webmail/` and proxies `/webmail-api` to
`POSTERN_DEV_API` (default `http://127.0.0.1:18080`). Verified: `npm run
check` green, built asset URLs start with `/webmail/`, corpus lint clean.
Brief.

## [2026-10-20] done | Brief 02: a local Stalwart with seeded mail

`dev/` runs Stalwart v0.16.25 and its CLI in Docker on loopback ports 18080
(HTTP), 12525 (SMTP) and 11143 (IMAP). `npm run dev:mail` creates alice and
bob with passwords in the git-ignored `dev/.env`, and `npm run dev:seed`
imports about 2,800 messages for alice, including 17 hostile fixtures and the
counts in `dev/seed/manifest.json`. Stalwart creates no All Mail mailbox and
cannot search headers; both are now in
[gmail-on-jmap.md](wiki/gmail-on-jmap.md). Verified: session 200, label counts
match the manifest, IMAP and SMTP work, no secret in tracked files.
Brief.

## [2026-10-20] done | Brief 03: the JMAP client

`@postern/jmap` has the session with URL rebasing, a batching request builder
with back-references that splits to fit Stalwart's limits, typed wrappers for
every object the briefs use, blobs, a state cache for `/changes` and
`/queryChanges`, and a `fetch()`-based push reader with backoff and a polling
fallback. The polling fallback in [architecture.md](wiki/architecture.md) was
wrong (the session state never moves) and is corrected. 129 tests green,
including 15 against `dev/`. Brief.

## [2026-10-20] decision | Sign in again after a reload; no client registration

The owner chose to keep tokens dying with the tab: a reload signs in again.
The service-worker and saved-password alternatives each leave a secret that
another estate app's script can reach. Postern is not registered as an OAuth
client, because Stalwart only checks registration when production turns it
on. Both are in [decisions.md](wiki/decisions.md); the two open questions are
gone, and a new one asks whether to shorten production's token lifetimes.

## [2026-10-20] done | Brief 04: sign-in through Stalwart

`AuthSession` in `@postern/jmap` runs PKCE sign-in with the TOTP step, keeps
the tokens in private fields, refreshes ahead of expiry with one refresh in
flight, and signs out after 8 idle hours. `web/src/auth` has the two-step
sign-in page, the session-expired dialog and `useJmap()`. Stalwart cannot
revoke tokens; [security.md](wiki/security.md) records what that costs.
Verified in Chrome and against `dev/`, including TOTP for bob. 182 tests.
Brief.

## [2026-10-20] done | Brief 05: the app shell and visual system

Gmail's layout in Postern's own palette, type and mark, with light and dark
themes, three densities, hash routes with working back and forward, label
counts from `Mailbox/get`, a toast, and states for loading, empty labels and
being offline. Later briefs fill placeholder files the shell already renders.
[design.md](wiki/design.md) records the tokens. Verified in Chrome against
`dev/`; 260 tests. Brief.

## [2026-10-20] done | Brief 06: the conversation list

One row per conversation, paged 50 at a time in one batched request each,
with Gmail's senders line, label chips, selection (ranges, "select all N"),
a toolbar, hover actions, and optimistic archive, delete, star, read and
important with Undo. All Mail lists everything outside Spam and Trash, as in
Gmail ([gmail-on-jmap.md](wiki/gmail-on-jmap.md)). The list exposes hooks for
live updates (brief 11) and shortcuts (brief 14). Checked from IMAP; 358
tests. Brief.

## [2026-10-20] decision | Display settings and label colours stay per device

The owner chose the browser over a FileNode settings file or a hidden
settings message. Recorded in [decisions.md](wiki/decisions.md); the open
question is gone.

## [2026-10-20] done | Brief 09: labels

Gmail's label menu (checkboxes, indeterminate, search, create), Move to,
create, rename, nest and delete, a label manager in `#settings/labels`,
colours, "show if unread", and drag a conversation onto a label. Labels made
in Postern appear as IMAP folders and the reverse. Deleting a label never
leaves a message with no label (checked with `Email/get`).
Brief.

## [2026-10-20] done | Brief 10: search

A pure operator parser and filter builder in `@postern/jmap`, the search box
with suggestions and an advanced-search dropdown, and results with
highlighted snippets and every list action. What Stalwart's search can and
cannot do is now in [gmail-on-jmap.md](wiki/gmail-on-jmap.md).
Brief.

## [2026-10-20] done | Brief 11: live updates and notifications

New mail, stars and moves show without a reload; the tab title and favicon
carry the Inbox unread count; desktop notifications are opt-in, per device,
Inbox only, sender and subject only. Reconnects after a server restart were
checked by the controller, which also fixed the dev proxy holding
event-stream headers. [architecture.md](wiki/architecture.md) has the as-built
notes. Brief.

## [2026-10-20] done | Brief 07: reading a conversation

The conversation view with Gmail's folding, message cards with the real
address beside every name, details from `Authentication-Results`, show
original, attachments with image and PDF preview, and bodies sanitised with
DOMPurify into sandboxed `srcdoc` frames with remote content blocked until
asked. Checked in Chrome against all 17 hostile fixtures. How it was built,
and its known gaps, are in [security.md](wiki/security.md).
Brief.

## [2026-10-20] resume | Briefs 01-07 and 09-11 done; next 08, then 12 and 15

The owner's answers for this run (2026-10-20): sign in again after a reload,
display settings per device, no offline mail, and build every brief through
17 with brief 18 left for the owner to commit and deploy. Waves still to run:
08, then 12 with 15, then 13, 14, 16, 17 and 18. Each brief's outcome note in
`briefs/done/` names the hooks later briefs plug into (the shell renders
placeholder files at each later brief's paths). The dev Stalwart must not be
reset while agents run; integration test files run one at a time.

## [2026-10-20] maintenance | Rendering hardened after a security review

A review of brief 07 found no path from a message to script in Postern's
origin. It found one Important defect: a double-escaped CSS `url()` came out
of the sanitiser as a working single escape, so blocking a tracking pixel
rested on the frame's CSP alone. Fixed, with four Minor ones (nested-CSS
`position`, bidi isolation, forgeable link pills, preview size caps). See
[security.md](wiki/security.md).

## [2026-10-20] done | Brief 08: compose and send

Docked, stackable composer windows and inline replies; recipient chips;
a rich-text editor whose every HTML input is sanitised; attachments with
upload progress and pasted images as `cid:` parts; autosaved drafts; send
with undo; reply, reply all and forward threaded with `In-Reply-To` and
`References`. What Stalwart does with drafts, forwards and failed deliveries
is in [gmail-on-jmap.md](wiki/gmail-on-jmap.md).
Brief.

## [2026-10-20] done | Brief 12: settings

General, Accounts, Labels and a Filters placeholder under `#settings/`,
applying at once. Per-device preferences live in `web/src/prefs/`; the
decision now says which are device-wide and which per account. What
Stalwart's vacation responder, quota and identities do is in
[gmail-on-jmap.md](wiki/gmail-on-jmap.md). Conversation view off is filed as
a todo. Brief.

## [2026-10-20] done | Brief 15: contacts

JMAP Contacts in `@postern/jmap`, a Contacts page at `#contacts`, recipient
autocomplete from contacts and from people alice has written to, sender
hover cards, and a Contacts group in search suggestions. Checked over
CardDAV. Stalwart's contact quirks are in
[gmail-on-jmap.md](wiki/gmail-on-jmap.md). Brief.

## [2026-10-20] maintenance | Composer fixed after a review

A review of brief 08 found the composer's sanitising sound and three
Important bugs: popping out an inline reply lost recent typing, two
composers could hold one draft and leave duplicates, and closing during an
upload saved the draft without the file. All fixed with tests, along with
three Minor ones (marker classes kept on pasted HTML, conversation actions
touching a hidden reply draft, discard during undo send). New messages now
start from the per-device default identity. Still open: deleting a
conversation from the list moves its open reply draft to Trash, and the
composer's next autosave puts it back (`web/src/actions/plans.ts`).

## [2026-10-20] done | Brief 13: filters, blocking and spam

Gmail-style filters saved as one generated Sieve script, "Filter messages
like these" with "Also apply to matching conversations", Block sender, and
Report spam / Not spam, which train Stalwart's classifier (the open question
is answered and gone). The vacation responder and the filters share
Stalwart's single active script slot; [gmail-on-jmap.md](wiki/gmail-on-jmap.md)
explains. Dev's inbound SMTP throttles are off. Brief.

## [2026-10-20] done | Brief 14: keyboard shortcuts and accessibility

Gmail's shortcuts with `g` sequences and a searchable help sheet, and an
accessibility pass: axe-core clean on every route in both themes, contrast
checked per token pair, focus restored after list actions, reduced motion
honoured, no horizontal scroll at 640 px. The screen-reader check by ear is an
owner step listed in the brief.

## [2026-10-20] decision | No offline mail; closed-app notifications name the sender

The owner chose no offline mail: the installed app caches its shell and
nothing else. The controller kept sender and subject in closed-app
notifications, which Stalwart's `emailpush` delivers encrypted without any
token in the worker, and recorded the cost (a displayed notification is
readable by any script on the origin) so the owner can flip it. Both are in
[decisions.md](wiki/decisions.md); the offline open question is gone.

## [2026-10-20] done | Brief 16: installable app, Web Push and the phone

A PWA scoped to `/webmail/` caching only its shell, Web Push while closed
(checked through FCM and Mozilla), and a phone layout with swipe actions,
pull to refresh and a floating Compose button. The service worker's estate
rules (no `Service-Worker-Allowed`, no root-scope worker anywhere on the
origin) are in [security.md](wiki/security.md).
Brief.

## [2026-10-20] done | Brief 17: security hardening

A Playwright suite behind Caddy proves every hostile fixture harmless, the
final CSP works on every screen, and no secret reaches storage, URLs, logs
or another page on the origin. The headers brief 18 must set are in
[security-headers.md](wiki/security-headers.md), findings in
[security-findings.md](wiki/security-findings.md). It found one High: the
service worker's cache is writable by any script on the origin.
Brief.

## [2026-10-20] maintenance | The service worker serves only verified files (F1)

Brief 17 found that any script on the shared origin could rewrite the
service worker's precache and gain a lasting foothold. The worker now keeps
its own cache, checks every file against a SHA-256 baked into `sw.js` at build
time, and builds each response itself with the production headers, so a
forged entry or stripped headers are never served. The installed app still
opens offline to the sign-in page. Also fixed: `SKIP_WAITING` only from a
`/webmail/` window (F7), worker messages only from Postern's own worker (F8),
and a page reload on a worker update only while signed out and hidden. See
[security-findings.md](wiki/security-findings.md).

## [2026-10-21] done | Brief 18: the deploy, prepared for the owner

`vps-deploy` gained the `postern` stack and the `/webmail-api` route
(committed there as `85f0934`, not pushed), with Postern's headers, a path
allowlist for the API and `webPushContact` for Web Push. The e2e Caddyfile
now matches production's block. Everything passes short of the deploy,
which is the owner's: commands and smoke test in
[status.md](wiki/status.md). With this, every brief is done.
Brief.

## [2026-10-21] maintenance | Seams fixed after a final review

Seven seams between finished briefs, fixed with tests. Every sign-out, user
or idle, first saves drafts, sends what is held for Undo and drops Web Push
(at most 3 s, [security.md](wiki/security.md)), then clears the address bar
and the undo list. Search opens a conversation in the search's scope, once
the labels are in. A toast's Undo runs its own action, `z` the newest, Undo
send and Block sender included. Open conversations keep in-flight stars and
mark arrivals read; session errors no longer toast. Brief 12's note that the
composer does not read the default identity yet is stale: it does.

## [2026-10-21] decision | The shared-origin cost, revisited as built

The "Served at /webmail" entry in [decisions.md](wiki/decisions.md) still
said a script elsewhere on the origin could frame Postern and use its tokens.
As built, `frame-ancestors 'none'` and COOP close that, no token is in any
storage, and the service worker refuses planted files. The entry now names
what such a script can still do (preferences, notifications, the worker's
registration, and a look-alike sign-in form the password manager may fill).
The decision itself stands.

## 2026-10-21: brief 19 filed, Postern gets its own origin

The owner asked for Postern on its own subdomain, `postern.<domain>`. `vps-deploy` brief 14 routes it, with Stalwart's API on the same host at `/webmail-api`, so Postern stays same-origin with its API and the CORS objection in "Served at /webmail, sharing the estate's origin" no longer applies. Brief 19 moves the base from `/webmail/` to `/` and revisits that decision. Nothing was deployed at `/webmail`, so no install or push subscription is lost. Whether a session should now survive a reload is left as an open question for the owner.

## 2026-10-22: brief 19 done, Postern at the root of postern.<domain>

The base moved from `/webmail/` to `/`, with `vps-deploy` brief 14 routing
`postern.<domain>` and Stalwart's API on the same host. The e2e harness now
puts the stand-in for another estate app on a second origin (same site,
`localhost:5194`), which is what the apex apps are to Postern now, and
`tokens.spec.ts` asserts that it sees nothing of Postern's: no cookie, no
worker registration, no preferences, no cache. The three cache-poisoning tests
write from a Postern page, because no other app can reach Postern's Cache
Storage any more; the hash check (F1) still refuses every rewritten file. A
first attempt wrote from Caddy's 404 for a refused API path, but Chrome
replaces an empty 404 with its own error page.

[decisions.md](wiki/decisions.md) records the revisit: the CORS objection held
only with the API on another origin. [security.md](wiki/security.md) drops the
list of what another app could do on the shared origin and keeps what a
script on Postern's own origin could. "No staying signed in across a reload"
named its own origin as the revisit condition; it is met, nothing changed, and
the question is in [open-questions.md](wiki/open-questions.md) for the owner.

Checked: typecheck, lint, 1135 unit tests, and all 34 browser tests against
the local Stalwart (started with `npm run dev:mail`, not reset). A production
build's `index.html`, manifest and worker use `/`. brief-board is down
(since 2026-10-13), so the brief's progress is recorded here only.

## [2026-10-23] todo | Briefs 20 and 21 filed: Base UI

The owner asked for Base UI in the apps that still hand-build their widgets.
Postern has the most, so the work is split in two.
Brief 20 moves seven modal dialogs to Base
UI `Dialog`/`AlertDialog`, leaving the composer window native.
Brief 21 moves the menus,
popovers and sender card, leaving the two comboboxes hand-built.
brief-board is down (since 2026-10-13), so this is recorded here only.

## [2026-10-23] done | Brief 20: Base UI for the modal dialogs

Brief 20 is built. Six dialogs are Base UI
`Dialog`/`AlertDialog` through `shell/Modal`. The wrapper portals a dialog into
the full-screen composer (still a native modal `<dialog>`) when it is opened
from there or while it is up. `Question` keeps its Escape guard for the
composer, and `SessionExpiredDialog` loses its browser workarounds. LabelManager's
inline confirmation stays. 1166 unit and 34 browser tests pass. Focus now
returns to the trigger, where the native dialogs dropped it. The decision is in
[decisions.md](wiki/decisions.md).

## [2026-10-23] done | Brief 21: Base UI for the menus and popovers

Brief 21 is built. The menus,
including the composer's More options, are Base UI `Menu`s. The account card,
the label panel (button and keyboard) and advanced search are `Popover`s. Menu
items run from `finalFocus`. The composer's menu portals into the full-screen
composer and keeps Escape to itself. Advanced search portals into the search
root. The keyboard's label popover now opens under the focused row. The sender
card stays hand-built, because PreviewCard isn't keyboard navigable and the
card has actions. 1166 unit and 34 browser tests pass.

## [2026-10-23] todo | Briefs 22 and 23 from the parked todos

22: conversation view off. A message row is a
`Conversation` holding one message, so the planners, selection and undo should work
unchanged; the list queries without `collapseThreads` and keys its cache on the mode.
23: schedule send. Step one tests a future `sendAt`
against the dev Stalwart, including cancel and restart; if Stalwart doesn't hold the
message the brief stops and moves to `superseded/` with the finding, since undo send is
client-held and there is no server-side precedent to lean on. Snooze, inbox category tabs
and calendar invites stay parked for the owner's call.

## [2026-10-23] decision | Snooze runs in the browser; brief 24

Asked what snooze does without a server-side mechanism, the owner chose the
browser-only version over a scheduler service or dropping it. Recorded in
[decisions-mail.md](wiki/decisions-mail.md). Brief 24 keeps the wake-up
time on the server as a keyword beside a hidden Snoozed label, so every device agrees,
and wakes conversations once a minute while Postern is open.

## [2026-10-23] maintenance | decisions.md split in two

Adding the snooze entry took `decisions.md` past 200 lines. The calls about how mail
behaves (labels and archive, per-device settings, no offline mail, closed-app
notifications, snooze) moved verbatim to [decisions-mail.md](wiki/decisions-mail.md);
architecture and security stay in [decisions.md](wiki/decisions.md). Links in
`security.md`, the conversation-view todo and two code comments now point at the new page.

## [2026-10-23] decision | No inbox category tabs

The owner dropped the inbox category tabs: with no classifier in Stalwart, header rules
would misfile too much. Recorded in [decisions-mail.md](wiki/decisions-mail.md); the todo
is marked dropped.

## [2026-10-23] todo | Brief 25: a calendar invite's card and reply

The owner chose a card and a reply only, over adding an "Add to Almanac" button or a
calendar inside Postern. Brief 25 first checks
what Stalwart 0.16 does with an iMIP REQUEST and whether it can send the REPLY, then
parses the VEVENT fields the card needs and shows them as inert text. No todos are parked
now.

## [2026-10-27] done | Brief 22: conversation view off

Brief 22 is built. A per-device pref,
`conversationView`, with a switch in General settings; with it off the list queries
without `collapseThreads` and every row is a conversation holding one message, so the
planners, undo, selection and label menus work unchanged. The row's `id` is the
message's and a new `conversationId` names the Thread it opens. Opening a message row
opens the whole conversation at that message through the conversation's controller,
leaving `web/src/conversation/` as it was; a reply draft's focus no longer scrolls it
away. The copy still says "conversation" in the toasts and the selection count, and
opening marks the whole conversation read; both are in the outcome for the owner.
1186 unit and 34 browser tests pass, and a live check in Chromium against the dev
Stalwart covered the acceptance. [gmail-on-jmap.md](wiki/gmail-on-jmap.md),
[design.md](wiki/design.md) and the [glossary](wiki/glossary.md) (conversation view)
are updated. brief-board is down (since 2026-10-13), so this is recorded here only.

## [2026-10-27] done | Brief 23: schedule send

Brief 23 is built. Step one found that Stalwart 0.16.25
refuses a client `sendAt` but holds a message given FUTURERELEASE `HOLDUNTIL` in the
envelope: it arrived seconds after its time, never before, survived a restart, and
`undoStatus: "canceled"` stopped it. Nothing changes state when a held message goes, so
the brief's "via the live updates" became a reconciler the composer store runs at start-up,
on focus, after each send time and from the Scheduled page; a message that goes while
Postern is closed is filed in Sent at the next open. The Send button has a menu with
Schedule send (three presets and a picked time, in the browser's time zone), `#scheduled`
lists what waits with Cancel send, and Drafts, the inline reply and the drafts-only opener
leave `$scheduled` messages alone. The composer's menus had opened behind the docked
window since brief 21 (z-index 10 under the layer's 55); they are at 80 now. 1211 unit and
34 browser tests pass, and a live run through the UI covered the acceptance. Findings are
in [gmail-on-jmap.md](wiki/gmail-on-jmap.md); the glossary has "scheduled message".
brief-board is down (since 2026-10-13), so this is recorded here only.

## [2026-10-27] done | Brief 24: snooze

Brief 24 is built. Step one found nothing in Stalwart 0.16.25 that
moves or flags a message at a time, so it runs in the browser as the owner chose; the
outcome names one indirect route (a held self-addressed message) for the owner to weigh.
Snoozed mail waits in a "Snoozed" mailbox, made on first use and found by name, with a
`$snoozed-<time>` keyword, and Snoozed sits between Starred and Sent. The toolbar's Snooze
menu has Gmail's choices and Unsnooze, and Undo works. A `SnoozeHost` in the shell wakes
conversations on time, on opening and on a reply. `receivedAt` can't move, so a woken
conversation gets `$woken` and the Inbox sorts that first until it is read; Inbox sort
changed for that. Two faults found live and fixed: the first look ran before the labels
loaded, and a reply right after a snooze fell inside the throttle. 1228 unit and 34 browser
tests pass, and a live run covered all four acceptance lines. While tidying, two brief-23
probe messages turned out to have been delivered after their submissions were destroyed:
only `undoStatus: "canceled"` stops a held message. That is now in
[gmail-on-jmap.md](wiki/gmail-on-jmap.md), and the probe mail is gone from bob's Inbox.
brief-board is down (since 2026-10-13), so this is recorded here only.

## [2026-10-27] done | Brief 25: a calendar invite's card and reply

Brief 25 is built. Step one found that Stalwart 0.16.25
leaves a delivered iMIP REQUEST as it came: nothing is added to the calendar, and
`/calendar/rsvp` only serves Stalwart's own invitations. So the browser parses the VEVENT by
hand (TZID through Intl, a VTIMEZONE's offset otherwise) and shows the card above the body:
Yes / No / Maybe on a REQUEST, "This event was cancelled" on a CANCEL, facts only when the
user isn't invited, no card for PUBLISH. Everything is text, and only an http(s) place is a
link. A reply is an ordinary email with a `method=REPLY` part from the invited identity, and
the answer stays on the invite as a `$rsvp-*` keyword. The seed gained bob's REQUEST and
CANCEL and a hostile invite. The hostile invite sits in `hostile/invites/`, so the
sanitiser's fixture test in `web/src/render/` (off limits) keeps its count. The dev Stalwart
was reseeded clean (Inbox 2147 / 2038 / 129 unread, Hostile 18). 1240 unit and 36 browser
tests pass; live, Yes reached bob with `PARTSTAT=ACCEPTED` and the same UID.
[gmail-on-jmap.md](wiki/gmail-on-jmap.md), [security.md](wiki/security.md) and the glossary
("invite") are updated. brief-board is down (since 2026-10-13), so this is recorded here only.

## [2026-10-28] todo | Conversation view off opens one message; snooze stays as built

The owner answered what briefs 22 and 24 left open. With conversation view off,
a message row should open that message alone and mark only it read, as Gmail
does; the copy that still counts conversations gets fixed with it. Filed as
conversation-view-off-opens-one-message.
Snooze stays browser-only: the held self-addressed message through FUTURERELEASE
was turned down, as it leaves an extra message in every snoozed thread.

## [2026-10-28] decision | Shorter tokens, and a reload keeps the session

The owner answered both open questions. Production's Stalwart tokens get
shorter: access 15 minutes, refresh about a day, renewed on each refresh, so a
copied refresh token dies within a day; that is a `vps-deploy` change. And a
reload keeps the session: the refresh token is kept in `sessionStorage`
(IndexedDB was offered and declined), cleared on sign-out and by the 8-hour idle
timeout; closing the tab still signs out. The two decisions entries are
revisited and `corpus/CLAUDE.md`'s token rule follows. A brief for the session
is to be written.

## [2026-10-28] todo | Brief 27: a reload keeps the session

Brief 27 builds the owner's
call of the same day: the refresh token, the account name and the last
activity time go to `sessionStorage` through an adapter the web app hands to
`AuthSession`, so the `jmap` package stays storage-free; the access token
stays in memory; sign-out, the idle timeout and a refused refresh clear it.

## [2026-10-28] done | Brief 26: conversation view off opens one message

Brief 26 is built. With
conversation view off a message row opens that message alone: the route names it in a third
segment (`#inbox/<conversationId>/<messageId>`), so a reload or Back shows the same one; the
reader shows it open under the conversation's subject, marks only it read, and its toolbar,
Reply, the keys and the label menus act on it alone (the reader lends a one-message
conversation to the label resolver, since `Thread/get` cannot fetch by a message id). `j` /
`k` in the reader open the next and previous message rows from rows the list keeps while
mounted, so they work with the reading pane off; after a reload in the reader they wait for
the list. The route decides what the reader shows: a link naming only the conversation (a
notification, "View message") still shows all of it. Every toast and count says "message"
with the pref off, through tokens in a new `actions/copy.ts`; the pref on keeps every string.
1272 unit and 40 browser tests pass (4 new in `conversation-view-off.spec.ts`), and the dev
mailbox is back at the manifest's counts. brief-board is down (since 2026-10-13), so this is
recorded here only.

## [2026-10-28] done | Brief 27: a reload keeps the session

Brief 27 is built. `AuthSession` takes a
`SessionStore` from the web app (the `jmap` package touches no storage), and the web app keeps
one record in this tab's `sessionStorage`: the refresh token, the account's address and name,
and the last activity, never the access token. It is saved after sign-in and after every
refresh that returns a refresh token, and cleared on sign-out, the idle timeout, a refused
refresh and before another account signs in. A reload shows a quiet "Signing you in…" page
and resumes with one refresh grant and no password; the idle clock goes on from the stored
activity, so a reload after 8 idle hours signs out. A refused token clears and shows the form;
an unreachable server shows the form with the offline notice and keeps the token. On the dev
Stalwart the same refresh token served three refreshes in a row, so a duplicated tab never
signs the other out. The acceptance line against production's token settings was skipped on
the coordinator's instruction (dev's defaults only), and the Android check is an owner step.
1291 unit and 46 browser tests pass; `tokens.spec.ts` now allows the refresh token,
and nothing else, in `sessionStorage`. [security.md](wiki/security.md) says what a script on
the origin can now read and that Chrome restores a closed tab's `sessionStorage`.
brief-board is down (since 2026-10-13), so this is recorded here only.

## [2026-10-28] lint | Sign-in and rendering on pages of their own

Brief 27's notes took `architecture.md` and `security.md` past the 200-line limit, so two
sections moved, unchanged but for their headings: Sign-in to [sign-in.md](wiki/sign-in.md),
and "Message rendering as built" to [rendering.md](wiki/rendering.md). Each old page keeps a
short section pointing to the new one; `routing.md` routes the two questions there.

## [2026-10-28] decision | Brief 27's two questions answered

The owner, in full-auto mode, took the recommended answers: `sessionStorage`
stays even though Chrome restores it with a reopened tab or a restored session,
and a resume that can't reach the server keeps the stored token for the next
reload. Recorded under the reload entry in [decisions.md](wiki/decisions.md).

## [2026-10-31] maintenance | README to the readme-docs standard, and a docs/ folder

The README said Postern was built through brief 17 and ready to deploy. It now follows the readme-docs standard: what it is, an honest status (briefs 01-27 done, nothing deployed), what it does including send later, snooze, invite cards and conversation view off, how it works with the request-path diagram, how to run it, the deploy, the layout and the license. `docs/` is new, with `getting-started.md`. There are no screenshots: the app needs a Stalwart to show mail, the dev one runs in Docker, and this workspace could not pull its images or run Stalwart another way. `docs/README.md` says where the images go and that they come from Alice's seeded test mailbox. Checked: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build`, and `vitest run` (1,259 passed, 32 skipped: the integration tests that need the local Stalwart).

## [2026-11-02] maintenance | Briefs reset

Part of an estate-wide reset. The twenty-seven briefs in `briefs/done/` are
folded into the wiki and deleted, with the five todos they were promoted from;
the dropped inbox-category-tabs todo stays as the record of that call. Brief
numbering restarts at 01. The old briefs read like the grilling that fed the
first corpus. The last commit that held them is `f471709`: read one with
`git show f471709:corpus/briefs/done/24-snooze.md`. Brief numbers in the
entries above refer to that set.

New pages: [overlays.md](wiki/overlays.md) (the Base UI wrapper and what
stayed hand-built) and
[keyboard-and-accessibility.md](wiki/keyboard-and-accessibility.md) (the
shortcut registry, the axe and contrast results, the gaps, and the
screen-reader check that lived only in the old brief). The other pages cite
dates instead of brief numbers, and [status.md](wiki/status.md) is a per-area
snapshot with the owner steps kept. Code comments no longer cite brief
numbers.


## [2026-11-05] check | Deployed, and the smoke test passed

Postern has been live on its own host since `vps-deploy`'s rollout of
2026-11-02; on 2026-11-05 the owner reported its smoke test passed.
[status.md](wiki/status.md) says so and keeps the checks still open: the
screen reader, the Android install and reload, real push and the token
lifetimes' reload check.

## [2026-11-09] todo | Three briefs: house style, Base UI conventions, Tailwind

Wrote briefs 01 (the house style and the quality harness), 02 (Base UI by
the conventions) and 03 (the web app to Tailwind), from the owner's calls of
2026-11-09. No bump brief: `@base-ui/react` is pinned `1.9.0` and the lockfile
resolves it. No server brief: Postern has no Fastify server and its rules
forbid a backend. Measured on 2026-11-09: Prettier churn is the largest in the
estate (least at width 180, 2,870 diff lines in 160 files; 10,398 lines in 274
files at 120), 536 non-null assertions (82 outside tests), 7 files import Base
UI outside a `ui/` folder, and the 19 stylesheets (5,736 lines) are imported
from 35 places. `npm run check` is green with the integration tests skipped
when the local Stalwart is down. They wait on the grilling of 2026-11-10.

## [2026-11-10] todo | Briefs 01-03 revised to the owner's grilling, and brief 04 added

The owner's grilling of 2026-11-10 (and the technical calls beside it) changed the three briefs. **01** (the harness): `house-style` vendored with a `house-style:sync` script (Q6), width 120 (Q8, Q51) with the one-off cost stated (10,398 diff lines in 274 files; at least 160 files change at any width), and the 536 non-null assertions settled as an error in source and a warning in tests (Q47: 82 fixed, 454 left as warnings). **02** (Base UI): the 7 files behind wrappers in `web/src/components/ui/`, which stays the wrappers' home (Q15, Q59); the navigation drawer becomes Base UI's `Drawer`, closed by a swipe too (Q40); the invite answer a guarded `ToggleGroup`, the settings radios stay a `RadioGroup` (Q41, Q57); form dialogs set `disablePointerDismissal` (Q58); jsdom tests only for wrappers with logic (Q60). **03** (Tailwind): the `layer(legacy)` method kept; a first visit now shows the light theme and the theme setting reads Light, Dark and System, with a `data-theme` `@custom-variant dark` declared (Q18); parity "close enough" (Q19); the 60 class-based test selectors move to roles (Q62); Postern is ninth in the migration order (Q20). Every brief now says commits on `main`, no branch, no pull request (Q4, Q31). New: [brief 04](briefs/done/04-a-redesign-with-hallmark-on-the-estate-board.md), a redesign with Hallmark on the estate board (Q39).

## [2026-11-11] brief | 01 The house style and the quality harness

Built on `main`, local. House-style 1.1.0 vendored, Prettier at width 120 (one
reformat commit, 279 files, bundle compare: 3 JSX text splits, none else),
`verbatimModuleSyntax` and `erasableSyntaxOnly` (4 parameter properties became
declared fields), the house ESLint config with an explicit typed `project` list
(`projectService` left 165 files without a project), 83 source `!` narrowed
(453 in tests left as warnings), knip and dependency-cruiser in
`check:conventions` (`no-circular` a warning for the composer's 4 cycles), the
Base UI checker `--warn-only` (27 errors, 2 warnings), a root `CLAUDE.md` and
`.claude/rules/`. 32 tests in 6 files skip without the local Stalwart (decision
10 keeps the skip). `check:fast` takes about 7 s warm, `check` about 85 s.


## [2026-11-12] brief | 02 Base UI by the conventions

Built on `main`, local. Base UI is imported only under `web/src/components/ui/`
(`check-base-ui`: rule 3 from 8 findings to 0; rule 5 is 22, brief 03's, 4 more
than before from the new `modal`, `navDrawer`, `switch` and `radio` stylesheets;
rule 9 keeps 2 warnings, an icon inside a trigger, a false positive). Every
dialog has a `Title`, the schedule and snooze dialogs ignore a press outside,
`ConfirmDialog` has a pending state (Emptying Trash or Spam keeps its dialog up
until the server answers), the navigation below the wide breakpoint is a Base UI
`Drawer` that a touch swipe to the left closes (the label tree and scroll are
kept in `ShellLayout`), the toast is Base UI's, five settings are switches, the
settings choices a `RadioGroup`, the invite answer a guarded `ToggleGroup`. Two
class hooks became `data-` attributes. See [overlays.md](wiki/overlays.md).

## [2026-11-12] fix | Failure toasts stay until dismissed

The 17 `toast.show` calls that report a failure now pass `duration: null` (the
standing estate ruling), so none times out; the toast wrapper already supported
it. One assertion in the composer store's tests covers the send failure. A todo
records the three `compose-send` integration tests that fail against the dev
Stalwart, from before brief 02: `todos/compose-send-integration-failures.md`, replaced on
2026-11-19 by [brief 05](briefs/done/05-compose-send-tests-pass-every-time-or-the-bug-is-found.md).

## [2026-11-12] decision | Tailwind, with Base UI

The owner's call of 2026-11-09 (the Tailwind half of "Base UI under the overlays; the
composer window stays native") is in force: Postern's web app is Tailwind v4 on
Base UI wrappers, one stylesheet (`web/src/styles/index.css`), tokens as `@theme`.
The composer window, the two comboboxes and the sender card stay as they were.
See [decisions.md](wiki/decisions.md).

## [2026-11-12] feat | The web app to Tailwind

All 22 stylesheets became utilities (a script did the class moves, then each
class and selector was checked by hand against screenshots: 1280, 390, 1024 and 800
px, light and dark, pixelmatch against the build before). `Button`, `Input` and the
`IconButton` classes are the shared looks. The theme is Light, Dark or System, light
on a first visit, with `web/public/theme-boot.js` setting the kept choice before the
first paint. The 60 class-based test and e2e selectors moved to roles (the message
frame's iframes carry `data-testid`). Brief 03 done; the owner deploys with
`node cli.ts postern deploy`.


## [2026-11-13] decision | The redesign direction is approved: "The reading desk"

The owner approved the redesign direction "The reading desk" on the estate redesign board, with every
question on the board standing as proposed. Brief 04's build starts: tokens first, then one screen per
commit. Three decisions reopen with the approval (the reading pane's default, the phone's navigation, the
row density); `wiki/decisions.md` records each when the build lands.

## [2026-11-13] feat | The redesign, "The reading desk"

Brief 04 built on `main`: the board's tokens, two islands on a deeper canvas, three-line rows with an unread
dot under one 48 px head, the reading pane on by default, a phone bottom bar, the reader's head band, a 520 px
composer window, still loading rows. Three design lines reopened and changed (the reading pane's default, the
phone's navigation, the row density), each dated in `wiki/decisions.md` with the old line kept. A contrast
script joined `npm run check`; Docker-free Floor specs (focus ring, reduced motion, 390 px overflow) run on a
stub of the mail API in `web/e2e/desk/`. The owner deploys with `node cli.ts postern deploy` and runs the
Stalwart browser suite once (`npm run test:e2e`).

## [2026-11-19] incident | The compose-send tests read their drafts through the search index

**Symptom.** Three tests in `web/test/integration/compose-send.test.ts` failed now and then
against the local Stalwart: `expected [] to deeply equal [ '<id>' ]`, a 5 s timeout, then
`messageId` of undefined (the todo of 2026-11-12). Brief 05's loop: 20 of 20 runs passed
alone on a quiet machine, 19 of 20 beside a full `npm run check`.

**Root cause.** Stalwart indexes new mail for search in the background. The first test read
its fresh draft with a `subject` search, which can miss a message for some milliseconds after
it is written; `Email/get` by id, `inMailbox`, `hasKeyword` and `Thread/get` see it at once.
The id in the failure was the draft's email id, not an inline image's content id. The draft
was never sent, so the next two tests failed after it.

**Fix.** `d90590a`: the file reads what it wrote by id and searches only to poll for
delivered mail and to sweep up. A regression test saves behind 200 new messages in bob's
account and reads the draft back by id; with the old read by search it failed 19 of 20 runs.
After the fix: 20 of 20 alone, 15 of 15 beside a check, three full checks green with the
local Stalwart up. The app reads its own writes by mailbox and keyword, not by search, so it
is unaffected. Brief 05 done; no deploy.

## [2026-11-19] incident | The schedule-send test could pass on an empty search
`schedule-send.test.ts` checked `(await find(a, TAG)).every(...)` right after scheduling;
with Stalwart's search index behind, the list was empty and `every` passed without checking.
**Fix.** `1e4a507`: it reads the two drafts by id (and fails on a missing id), reads bob's
Inbox by `inMailbox` for the two "nothing arrived" checks, and records every id it makes so
the sweep does not depend on the index (a lagging sweep had left two messages in bob's Inbox
and failed the next compose-send run). With the drafts written to the Inbox instead of Drafts,
the test fails; put back, 10 of 10 runs pass, then `npm run check` exit 0 with Stalwart up
(1,322 tests) and with `CI=1` without it. No other integration test had the shape. Test only,
no deploy. By [brief 06](briefs/done/06-the-schedule-send-test-checks-what-it-scheduled.md).

## [2026-11-20] maintenance | The redesign's board page copied into the repo

The estate redesign board is a private canvas, so `design/estate-redesign/` now holds a copy of this app's page on it and the build behind it: the directions, the judges' and the controller's rulings, the critique, the token hand-off, the board's notes, the owner's decisions, the proposed screens (as HTML with renders, or as the board's own artboard sources), and today's shots from before the redesign. It is the design record of brief 04, which built it; its README says what each file is. Prettier and the Docker build skip the folder.

## [2026-11-23] todo | Enter waits for the keyboard to finish a word

From the modern-web-guidance research (my-personal-skills): `RecipientInput` and `LabelMenu` act on Enter with no
composition check, unlike the global shortcuts. Unverified; the
[todo](todos/enter-waits-for-the-keyboard-to-finish-a-word.md) starts with a check on Android.

## [2026-11-24] fix | Enter and Tab wait for the keyboard to finish a word

`RecipientInput` and the label menu's search now return early on a key the input method still owns
(`event.nativeEvent.isComposing`, or keyCode 229 for Safari), through one `isComposingKey` helper in `web/src/lib/ime.ts`.
Component tests cover both. Unverified on a phone: the owner's Android check follows the deploy. By
[brief 07](briefs/done/07-enter-waits-for-the-keyboard-to-finish-a-word.md).

## [2026-12-01] todo | Task 08: Find the AI tells in Postern's UI text

Filed from the owner's ask of 2026-12-01 to unslop the UIs, one research brief per project with an interface. It reads the UI text against the unslop skill's patterns, presents the findings in `wiki/ui-text.md`, and puts the proposed changes in a todo for the owner's go. No code changes. See [briefs/done/08-find-the-ai-tells-in-the-ui-text.md](briefs/done/08-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-01] todo | Task 08 widened to the look

The owner asked for the look as well as the words. The brief now also runs impeccable's detector over the UI source and reads the main screens against its product slop test; a change to an approved look is an Owner call. Its output moves to `wiki/ai-tells.md` and `todos/unslop-the-ui.md`. See [briefs/done/08-find-the-ai-tells-in-the-ui-text.md](briefs/done/08-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-01] research | Task 08 done: the AI tells in Postern's UI text and look

Researched against the unslop patterns and impeccable's detector. Nothing outside `corpus/` changed. Result in [wiki/ai-tells.md](wiki/ai-tells.md); the Change rows wait for the owner's go in [todos/unslop-the-ui.md](todos/unslop-the-ui.md).

## [2026-12-02] brief | Briefs 09 and 10: interactions, transitions and animations

Filed from the owner's ask of 2026-12-02 ("Same for postern", after Satchel's: keep the main layout, improve interactions, transitions and animations). 09 is overlays (dialogs, menus, popovers, toasts' exit, the compose window's close, pressed states). 10 is the list and reading pane (opening a message, a row leaving or arriving, folder switch, star, refresh). Both depend on my-personal-skills task 53 and widen design.md's motion line. The drawer already had enter and exit states; the swipe and pull gestures are left alone. See [briefs/done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md](briefs/done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md).

## [2026-12-03] brief | Brief 09 done: overlay motion

Dialogs, menus, popovers, toasts and the compose window enter and leave with the durations and curves of the brief; buttons, icon buttons and the nav Compose button have a pressed state. New tokens `--ease-in`, `--duration-press`, `--duration-menu-in`, `--duration-menu-out` and `--duration-exit`; the shared class strings are in `web/src/components/ui/motion.ts`; the `pop` and `toast-in` keyframes went. The compose window leaves as an inert copy because the store disposes the session at once. Dialogs leave only where the opener keeps them mounted. See [briefs/done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md](briefs/done/09-overlay-motion-dialogs-menus-toasts-and-the-compose-window.md) and [wiki/overlays.md](wiki/overlays.md).

## [2026-12-03] brief | Brief 10 done: opening mail, leaving the list and refresh

Opening a message where it fills the screen slides it in over the list and Back slides it out (a View Transition the router holds until the browser has the old screen). Beside the list the pane fades its new content in, a folder switch fades the rows in, a row that leaves collapses as an inert copy while the rows below glide up, a row that comes back or arrives fades down, the star pops and the pull indicator eases back. The helpers are in `web/src/lib/motion.ts` and do nothing under reduced motion; new tokens `--duration-pane`, `--duration-row`, `--duration-slide`, `--duration-slide-back` and `--ease-slide`. Checked by hand in desktop Chromium at 1280 and 390 with touch; Android Chrome and its back gesture wait for the owner. See [briefs/done/10-opening-mail-leaving-the-list-and-refresh.md](briefs/done/10-opening-mail-leaving-the-list-and-refresh.md).

## [2026-12-03] brief | Brief 11 done: every dialog leaves as it enters

Confirmations, Show original, the composer's questions, Schedule send, Snooze and Session expired stay mounted and take `open`, so the 120 ms exit plays on close; `useLastPresent` keeps the last value for the exit where the parent clears it. Checked in desktop Chromium at 1280 and 390 with touch for Show original, Block sender, discard and Schedule send; the rest rely on the shared components. See [briefs/done/11-every-dialog-leaves-as-it-enters.md](briefs/done/11-every-dialog-leaves-as-it-enters.md) and [wiki/overlays.md](wiki/overlays.md).

## [2026-12-09] brief | Brief 12 done: the idle timeout test on fake time, the composer's imports one way

The idle timeout test uses fake timers (20 of 20 under CPU load). The composer's shared types live in `web/src/composer/types.ts`, the cycle is gone and `no-circular` is an error again. See [briefs/done/12-the-idle-timeout-test-runs-on-fake-time-and-the-composers-imports-run-one-way.md](briefs/done/12-the-idle-timeout-test-runs-on-fake-time-and-the-composers-imports-run-one-way.md).

## 2026-12-22 — security | Vite 8.3.8

From 8.2.2. GHSA-p4f5-76q4-ffq7 (critical): a dev server reachable from the network could be made to run code. Only the dev server and the build use Vite, so nothing needs a deploy. `npm run check` and the build pass.
