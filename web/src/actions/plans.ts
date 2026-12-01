import type { Id } from "@postern/jmap";
import {
  DRAFT,
  FLAGGED,
  IMPORTANT,
  SEEN,
  latest,
  shownMessages,
  type Conversation,
  type ConversationMessage,
  type ConversationScope,
  type MailboxRoles,
} from "./conversation";
import { planEdits, type MessageEdit, type MessagePlan, type MessageState } from "./patches";

export class MissingLabelError extends Error {
  readonly role: keyof MailboxRoles;
  constructor(role: keyof MailboxRoles) {
    super(`The account has no ${role}-role mailbox`);
    this.name = "MissingLabelError";
    this.role = role;
  }
}

function need(roles: MailboxRoles, role: keyof MailboxRoles): Id {
  const id = roles[role];
  if (id === undefined) throw new MissingLabelError(role);
  return id;
}

function removeWithFallback(message: MessageState, mailboxId: Id, archiveId: Id | undefined): MessageEdit | null {
  if (message.mailboxIds[mailboxId] !== true) return null;
  const others = Object.keys(message.mailboxIds).filter((id) => id !== mailboxId);
  if (others.length > 0) return { mailboxIds: { [mailboxId]: false } };
  if (archiveId === undefined) throw new MissingLabelError("archive");
  return { mailboxIds: { [mailboxId]: false, [archiveId]: true } };
}

export function archiveNeedsAllMail(conversations: readonly Conversation[], scope: ConversationScope): boolean {
  const inbox = scope.roles.inbox;
  if (inbox === undefined) return false;
  return conversations.some((c) =>
    movedMessages(c, scope).some((m) => m.mailboxIds[inbox] === true && Object.keys(m.mailboxIds).length === 1),
  );
}

export function planArchive(conversations: readonly Conversation[], scope: ConversationScope): MessagePlan {
  const inbox = need(scope.roles, "inbox");
  return planEdits(conversations.map(asMoved(scope)), (m) => removeWithFallback(m, inbox, scope.roles.archive));
}

export function planTrash(conversations: readonly Conversation[], scope: ConversationScope): MessagePlan {
  const trash = need(scope.roles, "trash");
  return planEdits(conversations.map(asMoved(scope)), (m) => moveOnly(m, trash));
}

function moveOnly(message: MessageState, target: Id): MessageEdit {
  const mailboxIds: Record<Id, boolean> = { [target]: true };
  for (const id of Object.keys(message.mailboxIds)) if (id !== target) mailboxIds[id] = false;
  return { mailboxIds };
}

export function destroyIds(conversations: readonly Conversation[], scope: ConversationScope): Id[] {
  const ids = new Set<Id>();
  for (const c of conversations) for (const m of shownMessages(c, scope)) ids.add(m.id);
  return [...ids];
}

export function planKeyword(
  conversations: readonly Conversation[],
  scope: ConversationScope,
  keyword: string,
  on: boolean,
): MessagePlan {
  return planEdits(conversations.map(asShown(scope)), () => ({ keywords: { [keyword]: on } }));
}

export function planRead(conversations: readonly Conversation[], scope: ConversationScope, read: boolean): MessagePlan {
  return planKeyword(conversations, scope, SEEN, read);
}

export function planImportant(
  conversations: readonly Conversation[],
  scope: ConversationScope,
  important: boolean,
): MessagePlan {
  return planKeyword(conversations, scope, IMPORTANT, important);
}

export function planStar(conversations: readonly Conversation[], scope: ConversationScope, on: boolean): MessagePlan {
  if (!on) return planKeyword(conversations, scope, FLAGGED, false);
  const groups = conversations.map((c) => {
    const shown = shownMessages(c, scope);
    if (shown.some((m) => m.keywords[FLAGGED] === true)) return { id: c.id, messages: [] };
    const newest = latest(shown);
    return { id: c.id, messages: newest ? [newest] : [] };
  });
  return planEdits(groups, () => ({ keywords: { [FLAGGED]: true } }));
}

export interface LabelChange {
  add?: readonly Id[];
  remove?: readonly Id[];
}

export function planLabels(
  conversations: readonly Conversation[],
  scope: ConversationScope,
  change: LabelChange,
): MessagePlan {
  const add = change.add ?? [];
  const remove = (change.remove ?? []).filter((id) => !add.includes(id));
  return planEdits(conversations.map(asShown(scope)), (m) => {
    const mailboxIds: Record<Id, boolean> = {};
    for (const id of add) mailboxIds[id] = true;
    for (const id of remove) mailboxIds[id] = false;
    const left =
      Object.keys(m.mailboxIds).filter((id) => !remove.includes(id)).length +
      add.filter((id) => !m.mailboxIds[id]).length;
    if (left === 0) {
      const archive = scope.roles.archive;
      if (archive === undefined) throw new MissingLabelError("archive");
      mailboxIds[archive] = true;
    }
    return { mailboxIds };
  });
}

export function planMove(
  conversations: readonly Conversation[],
  scope: ConversationScope,
  from: Id | undefined,
  to: Id,
): MessagePlan {
  if (to === scope.roles.trash || to === scope.roles.junk) {
    return planEdits(conversations.map(asMoved(scope)), (m) => moveOnly(m, to));
  }
  const fromSystem = from !== undefined && (from === scope.roles.trash || from === scope.roles.junk);
  return planEdits(conversations.map(asMoved(scope)), (m) => {
    if (fromSystem) return moveOnly(m, to);
    const mailboxIds: Record<Id, boolean> = { [to]: true };
    if (from !== undefined && from !== to) mailboxIds[from] = false;
    return { mailboxIds };
  });
}

function asShown(scope: ConversationScope) {
  return <M extends ConversationMessage>(c: Conversation<M>) => ({ id: c.id, messages: shownMessages(c, scope) });
}

function isDraftInDrafts(message: ConversationMessage, roles: MailboxRoles): boolean {
  return message.keywords[DRAFT] === true && roles.drafts !== undefined && message.mailboxIds[roles.drafts] === true;
}

export function movedMessages<M extends ConversationMessage>(
  conversation: Conversation<M>,
  scope: ConversationScope,
): readonly M[] {
  const shown = shownMessages(conversation, scope);
  const kept = shown.filter((m) => !isDraftInDrafts(m, scope.roles));
  return kept.length > 0 ? kept : shown;
}

function asMoved(scope: ConversationScope) {
  return <M extends ConversationMessage>(c: Conversation<M>) => ({ id: c.id, messages: movedMessages(c, scope) });
}
