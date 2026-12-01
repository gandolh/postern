import type { EmailAddress, Id, MailboxRole } from "@postern/jmap";
import type { MessageState } from "./patches";

export interface ConversationMessage extends MessageState {
  threadId: Id;
  receivedAt: string;
  from?: EmailAddress[] | null;
  to?: EmailAddress[] | null;
}

export interface Conversation<M extends ConversationMessage = ConversationMessage> {
  id: Id;
  messages: readonly M[];
}

export interface MailboxRoles {
  inbox?: Id;
  archive?: Id;
  trash?: Id;
  junk?: Id;
  sent?: Id;
  drafts?: Id;
}

export const ROLE_NAMES: readonly (keyof MailboxRoles & MailboxRole)[] = [
  "inbox",
  "archive",
  "trash",
  "junk",
  "sent",
  "drafts",
];

export type ScopeKind = "normal" | "trash" | "spam";

export interface ConversationScope {
  kind: ScopeKind;
  roles: MailboxRoles;
}

export function inScope(message: Pick<MessageState, "mailboxIds">, scope: ConversationScope): boolean {
  const { trash, junk } = scope.roles;
  switch (scope.kind) {
    case "trash":
      return trash !== undefined && message.mailboxIds[trash] === true;
    case "spam":
      return junk !== undefined && message.mailboxIds[junk] === true;
    default:
      return Object.keys(message.mailboxIds).some((id) => id !== trash && id !== junk);
  }
}

export function shownMessages<M extends ConversationMessage>(
  conversation: Conversation<M>,
  scope: ConversationScope,
): readonly M[] {
  const shown = conversation.messages.filter((m) => inScope(m, scope));
  return shown.length > 0 ? shown : conversation.messages;
}

export function latest<M extends ConversationMessage>(messages: readonly M[]): M | undefined {
  let best: M | undefined;
  for (const m of messages) if (!best || m.receivedAt >= best.receivedAt) best = m;
  return best;
}

export const SEEN = "$seen";
export const FLAGGED = "$flagged";
export const IMPORTANT = "$important";
export const DRAFT = "$draft";
export const JUNK = "$junk";
export const NOT_JUNK = "$notjunk";

export function isUnread(conversation: Conversation, scope: ConversationScope): boolean {
  return shownMessages(conversation, scope).some((m) => m.keywords[SEEN] !== true);
}

export function isStarred(conversation: Conversation, scope: ConversationScope): boolean {
  return shownMessages(conversation, scope).some((m) => m.keywords[FLAGGED] === true);
}

export function isImportant(conversation: Conversation, scope: ConversationScope): boolean {
  return shownMessages(conversation, scope).some((m) => m.keywords[IMPORTANT] === true);
}

export function labelIdsOf(conversation: Conversation, scope: ConversationScope): Id[] {
  const ids = new Set<Id>();
  for (const m of shownMessages(conversation, scope)) for (const id of Object.keys(m.mailboxIds)) ids.add(id);
  return [...ids];
}
