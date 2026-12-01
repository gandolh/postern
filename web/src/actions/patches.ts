import { escapePointer, type Id, type PatchObject } from "@postern/jmap";

export interface MessageState {
  id: Id;
  mailboxIds: Readonly<Record<Id, true>>;
  keywords: Readonly<Record<string, true>>;
}

export interface MessageEdit {
  mailboxIds?: Readonly<Record<Id, boolean>>;
  keywords?: Readonly<Record<string, boolean>>;
}

export class NoMailboxError extends Error {
  readonly messageId: Id;
  constructor(messageId: Id) {
    super(`The change would leave message ${messageId} in no label`);
    this.name = "NoMailboxError";
    this.messageId = messageId;
  }
}

function unescapePointer(segment: string): string {
  return segment.replace(/~1/g, "/").replace(/~0/g, "~");
}

export function editToPatch(message: MessageState, edit: MessageEdit): PatchObject | null {
  const patch: PatchObject = {};
  for (const [id, on] of Object.entries(edit.mailboxIds ?? {})) {
    if (on !== (message.mailboxIds[id] === true)) patch[`mailboxIds/${escapePointer(id)}`] = on ? true : null;
  }
  for (const [keyword, on] of Object.entries(edit.keywords ?? {})) {
    if (on !== (message.keywords[keyword] === true)) patch[`keywords/${escapePointer(keyword)}`] = on ? true : null;
  }
  if (Object.keys(patch).length === 0) return null;
  if (Object.keys(applyPatch(message, patch).mailboxIds).length === 0) throw new NoMailboxError(message.id);
  return patch;
}

export function applyPatch<T extends MessageState>(message: T, patch: PatchObject): T {
  let mailboxIds: Record<Id, true> | null = null;
  let keywords: Record<string, true> | null = null;
  for (const [path, value] of Object.entries(patch)) {
    if (path === "mailboxIds") {
      mailboxIds = { ...((value ?? {}) as Record<Id, true>) };
    } else if (path === "keywords") {
      keywords = { ...((value ?? {}) as Record<string, true>) };
    } else if (path.startsWith("mailboxIds/")) {
      mailboxIds ??= { ...message.mailboxIds };
      const id = unescapePointer(path.slice("mailboxIds/".length));
      if (value === true) mailboxIds[id] = true;
      else delete mailboxIds[id];
    } else if (path.startsWith("keywords/")) {
      keywords ??= { ...message.keywords };
      const keyword = unescapePointer(path.slice("keywords/".length));
      if (value === true) keywords[keyword] = true;
      else delete keywords[keyword];
    }
  }
  if (!mailboxIds && !keywords) return message;
  return { ...message, ...(mailboxIds ? { mailboxIds } : {}), ...(keywords ? { keywords } : {}) };
}

export function invertPatch(before: MessageState, patch: PatchObject): PatchObject {
  const inverse: PatchObject = {};
  for (const path of Object.keys(patch)) {
    if (path === "mailboxIds") inverse[path] = { ...before.mailboxIds };
    else if (path === "keywords") inverse[path] = { ...before.keywords };
    else if (path.startsWith("mailboxIds/")) {
      inverse[path] = before.mailboxIds[unescapePointer(path.slice("mailboxIds/".length))] === true ? true : null;
    } else if (path.startsWith("keywords/")) {
      inverse[path] = before.keywords[unescapePointer(path.slice("keywords/".length))] === true ? true : null;
    }
  }
  return inverse;
}

export interface MessagePlan {
  update: Record<Id, PatchObject>;
  inverse: Record<Id, PatchObject>;
  conversationIds: Id[];
  conversationOf: Record<Id, Id>;
}

export function emptyPlan(): MessagePlan {
  return { update: {}, inverse: {}, conversationIds: [], conversationOf: {} };
}

export function isEmptyPlan(plan: MessagePlan): boolean {
  return Object.keys(plan.update).length === 0;
}

export function planEdits<M extends MessageState>(
  groups: readonly { id: Id; messages: readonly M[] }[],
  edit: (message: M, group: { id: Id; messages: readonly M[] }) => MessageEdit | null,
): MessagePlan {
  const plan = emptyPlan();
  for (const group of groups) {
    let touched = false;
    for (const message of group.messages) {
      if (plan.update[message.id]) continue;
      const change = edit(message, group);
      if (!change) continue;
      const patch = editToPatch(message, change);
      if (!patch) continue;
      plan.update[message.id] = patch;
      plan.inverse[message.id] = invertPatch(message, patch);
      plan.conversationOf[message.id] = group.id;
      touched = true;
    }
    if (touched) plan.conversationIds.push(group.id);
  }
  return plan;
}

export function subPlan(plan: MessagePlan, messageIds: Iterable<Id>): MessagePlan {
  const out = emptyPlan();
  const conversations = new Set<Id>();
  for (const id of messageIds) {
    const patch = plan.update[id];
    const inverse = plan.inverse[id];
    const conversation = plan.conversationOf[id];
    if (!patch || !inverse || conversation === undefined) continue;
    out.update[id] = patch;
    out.inverse[id] = inverse;
    out.conversationOf[id] = conversation;
    conversations.add(conversation);
  }
  out.conversationIds = plan.conversationIds.filter((id) => conversations.has(id));
  return out;
}

export function reversePlan(plan: MessagePlan): MessagePlan {
  return {
    update: plan.inverse,
    inverse: plan.update,
    conversationIds: plan.conversationIds,
    conversationOf: plan.conversationOf,
  };
}
