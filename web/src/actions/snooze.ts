import type { Id } from "@postern/jmap";
import { snoozeKeyword, snoozeKeywordsOf, WOKEN } from "../snooze/keyword";
import { latest, SEEN, type Conversation, type ConversationScope, type MailboxRoles } from "./conversation";
import { planEdits, type MessagePlan } from "./patches";
import { MissingLabelError, movedMessages } from "./plans";
import { actionCopy, type ActionCopy } from "./copy";
import { formatSnoozeTime } from "../snooze/times";

export function planSnooze(
  conversations: readonly Conversation[],
  scope: ConversationScope,
  snoozedId: Id,
  at: Date,
): MessagePlan {
  const inbox = scope.roles.inbox;
  const keyword = snoozeKeyword(at);
  return planEdits(
    conversations.map((c) => ({ id: c.id, messages: movedMessages(c, scope) })),
    (m) => {
      const keywords: Record<string, boolean> = { [WOKEN]: false };
      for (const k of snoozeKeywordsOf(m)) keywords[k] = false;
      keywords[keyword] = true;
      const mailboxIds: Record<Id, boolean> = { [snoozedId]: true };
      if (inbox !== undefined) mailboxIds[inbox] = false;
      return { mailboxIds, keywords };
    },
  );
}

export interface UnsnoozeOptions {
  wake?: boolean;
}

export function planUnsnooze(
  conversations: readonly Conversation[],
  roles: Pick<MailboxRoles, "inbox">,
  snoozedId: Id | undefined,
  options: UnsnoozeOptions = {},
): MessagePlan {
  const inbox = roles.inbox;
  if (inbox === undefined) throw new MissingLabelError("inbox");
  const groups = conversations.map((c) => ({
    id: c.id,
    messages: c.messages.filter(
      (m) => (snoozedId !== undefined && m.mailboxIds[snoozedId] === true) || snoozeKeywordsOf(m).length > 0,
    ),
  }));
  const newest = new Set(
    groups.flatMap((g) => (options.wake ? [latest(g.messages)?.id] : [])).filter((id): id is Id => id !== undefined),
  );
  return planEdits(groups, (m) => {
    const keywords: Record<string, boolean> = {};
    for (const k of snoozeKeywordsOf(m)) keywords[k] = false;
    if (newest.has(m.id)) {
      keywords[SEEN] = false;
      keywords[WOKEN] = true;
    }
    const mailboxIds: Record<Id, boolean> = { [inbox]: true };
    if (snoozedId !== undefined) mailboxIds[snoozedId] = false;
    return { mailboxIds, keywords };
  });
}

export function snoozeCopy(at: Date, now: Date = new Date()): ActionCopy {
  const when = formatSnoozeTime(at, now);
  return actionCopy(
    `{Thing} snoozed until ${when}.`,
    `{n} {things} snoozed until ${when}.`,
    "Couldn't snooze the {thing}.",
    "Couldn't snooze {n} {things}.",
  );
}

export const UNSNOOZE_COPY = actionCopy(
  "{Thing} unsnoozed.",
  "{n} {things} unsnoozed.",
  "Couldn't unsnooze the {thing}.",
  "Couldn't unsnooze {n} {things}.",
);
