---
title: Unslop Postern's UI text and look
created: 2026-12-01
status: dropped
---

**Dropped 2026-12-11:** Postern was retired on 2026-12-10, so the pass was never filed.

The findings and the reasons are in [the wiki page](../wiki/ai-tells.md). This todo waits for the owner's go on it and
on its four owner calls. No brief is filed yet. Quoted strings keep the source's apostrophes and entities.

## The words

### Window title and lists

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/live/title.ts:4` | `` `Inbox (${unread}) — ${APP_TITLE}` `` | `` `Inbox (${unread}) · ${APP_TITLE}` `` | 13 |
| `web/src/live/title.test.ts:7,32` | `"Inbox (3) — Postern"`, `"Inbox (5) — Postern"` | `"Inbox (3) · Postern"`, `"Inbox (5) · Postern"` | 13 (tests move) |
| `web/src/send/ScheduledRoute.tsx:125` | `<span className="text-text-muted"> – {m.preview}</span>` | `<span className="ml-2 text-text-muted">{m.preview}</span>` | 13 |
| `web/src/send/ScheduledRoute.test.tsx:64,65` | `` `To: Bob BakerSooner one – About Sooner one${formatSendTime(SOON)}` `` and the Later line | the same without ` – ` | 13 (tests move) |

### Invites

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/invites/InviteCard.tsx:63` | `` `${day.format(start.at)} – ${day.format(last)} (all day)` `` | `` `${day.format(start.at)} to ${day.format(last)} (all day)` `` | 13 |
| `web/src/invites/InviteCard.tsx:79` | `` `${full.format(start.at)} – ${time.format(end.at)}` `` | `` `${full.format(start.at)} to ${time.format(end.at)}` `` | 13 |
| `web/src/invites/InviteCard.tsx:80` | `` `${full.format(start.at)} – ${full.format(end.at)}` `` | `` `${full.format(start.at)} to ${full.format(end.at)}` `` | 13 |

### Lists, labels and one failure in two wordings

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/list/ConversationList.tsx:655` | `will be deleted forever. This can't be undone.` | `will be deleted forever. You can't undo this.` | 11 |
| `web/src/labels/LabelManager.tsx:85` | `Labels are folders: the ones you make here show up as folders in your phone's mail app, and the other way round.` | `Labels you make here show up as folders in your phone's mail app, and the other way round.` | 11, 14 |
| `web/src/labels/LabelManager.tsx:86` | `Colours and "show if unread" are kept in this browser only.` | `Colours and "show if unread" stay in this browser only.` | 29 |
| `web/src/labels/LabelManager.tsx:63` | `"That didn't work. Try again."` | `"Couldn't change the label. Try again."` | 27 |
| `web/src/labels/LabelManager.tsx:76` | `Retry` | `Try again` | 11 |
| `web/src/shell/Nav.tsx:166` | `Retry` | `Try again` | 11 |

### "Could not" against "Couldn't" (about 60 sites use the second)

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/contacts/ContactsRoute.tsx:75` | `` `Could not delete: ${e.message}` `` and `"Could not delete the contact"` | `Couldn't delete: ...` and `"Couldn't delete the contact"` | 11 |
| `web/src/contacts/ContactsRoute.tsx:170` | `` `Could not save: ${e.message}` `` and `"Could not save the contact"` | `Couldn't save: ...` and `"Couldn't save the contact"` | 11 |
| `web/src/contacts/ContactsRoute.tsx:111` | `Contacts could not be loaded` | `Couldn't load contacts` | 11 |
| `web/src/contacts/SenderHoverCard.tsx:95` | `` `Could not add the contact: ${e.message}` `` and `"Could not add the contact"` | `Couldn't add the contact: ...` and `"Couldn't add the contact"` | 11 |
| `web/src/settings/AccountsSettings.tsx:45` | `Could not load your identities: {error}` | `Couldn't load your identities: {error}` | 11 |
| `web/src/settings/VacationForm.tsx:55` | `Could not load the vacation responder: {loadError}` | `Couldn't load the vacation responder: {loadError}` | 11 |
| `web/src/filters/FiltersSettings.tsx:99` | `Could not load your filters: {error ?? "unknown error"}` | `Couldn't load your filters: {error ?? "unknown error"}` | 11 |
| `web/src/settings/useSaved.tsx:31` | `` `Could not save: ${error instanceof Error ? error.message : "unknown error"}` `` | `Couldn't save: ...` | 11 |
| `web/src/settings/settings.test.tsx:197` | `"Could not save: nope"` | `"Couldn't save: nope"` | 11 (test moves) |

### Filters, vacation responder, settings

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/filters/BlockSender.tsx:10` | `"Filters are off while your vacation responder is on."` | `"Your filters are off while the vacation responder is on."` | 11 |
| `web/src/filters/BlockSender.test.tsx:121` | `Filters are off while your vacation responder is on\.` (in a regex) | `Your filters are off while the vacation responder is on\.` | 11 (test moves) |
| `web/src/filters/FiltersSettings.test.tsx:165` | `/Filters are off while your vacation responder is on/` | `/Your filters are off while the vacation responder is on/` | 11 (test moves) |
| `web/src/settings/VacationForm.tsx:12` | `"Your filters stop while the vacation responder is on: Stalwart runs one script at a time."` | `"Your filters stop while the vacation responder is on, because Stalwart runs one script at a time."` | 14 |
| `web/src/settings/GeneralSettings.tsx:37` | `Display settings are kept in this browser. A new device starts from the defaults.` | `Display settings stay in this browser. A new device starts from the defaults.` | 29 |
| `web/src/settings/AccountsSettings.tsx:82` | `Your password, 2-step verification and app passwords are managed on the mail server&rsquo;s account page.` | `Manage your password, 2-step verification and app passwords on the mail server&rsquo;s account page.` | 29 |

### Sign-in

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/auth/messages.ts:19` | `"The mail server couldn't sign you in just now. Try again in a moment."` | `"The mail server couldn't sign you in. Try again in a moment."` | 23, 30 |
| `web/src/auth/SignInForm.tsx:117` | `This extra step shows it's really you signing in.` | `This extra step confirms it's you signing in.` | 30 |

### Search notes (`jmap/src/search/parse.ts`)

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `jmap/src/search/parse.ts:77` | `"A quotation mark was never closed; the rest of the search is taken as quoted."` | `"A quotation mark was never closed. Postern treats the rest of the search as quoted."` | 14, 29 |
| `jmap/src/search/parse.ts:128` | `` `A stray ${tok.kind === "rparen" ? "parenthesis" : "brace"} was ignored.` `` | `` `Postern ignored a stray ${tok.kind === "rparen" ? "parenthesis" : "brace"}.` `` | 29 |
| `jmap/src/search/parse.ts:236` | `` `${name}: isn't supported (${why}); searched as plain words.` `` | `` `${name}: isn't supported (${why}). Postern searched it as plain words.` `` | 29 |
| `jmap/src/search/parse.ts:237` | `` `${name}: isn't a search operator here; searched as plain words.` `` | `` `${name}: isn't a search operator here. Postern searched it as plain words.` `` | 29 |
| `jmap/src/search/parse.ts:240` | `` `${name}: needs a value; it was left out.` `` | `` `${name}: needs a value. Postern left it out.` `` | 29 |
| `jmap/src/search/parse.ts:258` | `` `has:${v} isn't supported; searched as plain words.` `` | `` `has:${v} isn't supported. Postern searched it as plain words.` `` | 29 |
| `jmap/src/search/parse.ts:270` | `` `is:${v} isn't supported; searched as plain words.` `` | `` `is:${v} isn't supported. Postern searched it as plain words.` `` | 29 |
| `jmap/src/search/parse.ts:280` | `` `${name}: wants a date like 2026/01/31 or 2026-01-31; it was left out.` `` | `` `${name}: needs a date like 2026/01/31 or 2026-01-31. Postern left it out.` `` | 14, 29 |
| `jmap/src/search/parse.ts:289` | `` `${name}: wants a number and d, m or y, like 3d or 2m; it was left out.` `` | `` `${name}: needs a number and d, m or y, like 3d or 2m. Postern left it out.` `` | 14, 29 |
| `jmap/src/search/parse.ts:298` | `` `${name}: wants a size like 500, 10K or 5M; it was left out.` `` | `` `${name}: needs a size like 500, 10K or 5M. Postern left it out.` `` | 14, 29 |

## The look

No Change findings. The detector's one hit (`web/src/keys/HelpSheet.tsx:95`, a key cap) is a Keep, and the one look
question (the 2 px stripe on the active search suggestion, `web/src/search/SearchBox.tsx:223`) is Owner call 4 on the
wiki page.
