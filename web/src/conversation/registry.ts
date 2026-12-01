import type { Id, StateChange } from "@postern/jmap";
import { useSyncExternalStore } from "react";
import type { ConversationStore } from "./conversationStore";

const stores = new Set<ConversationStore>();

export function registerConversationStore(store: ConversationStore): () => void {
  stores.add(store);
  return () => {
    stores.delete(store);
  };
}

export function applyConversationStateChange(change: StateChange): Promise<void> {
  return Promise.all([...stores].map((s) => s.applyStateChange(change))).then(() => undefined);
}

export function mountedConversationStores(): readonly ConversationStore[] {
  return [...stores];
}

export interface ConversationController {
  conversationId: Id;
  messageId?: Id;
  openRow?(delta: 1 | -1): void;
  messageIds(): Id[];
  focusedMessageId(): Id | null;
  focusMessage(id: Id): void;
  nextMessage(): void;
  previousMessage(): void;
  toggleMessage(id?: Id): void;
  back(): void;
  reply(id?: Id): void;
  replyAll(id?: Id): void;
  forward(id?: Id): void;
  archive(): void;
  trash(): void;
  reportSpam(): void;
  markUnread(): void;
}

let active: ConversationController | null = null;
const listeners = new Set<() => void>();

export function setActiveConversation(controller: ConversationController): () => void {
  active = controller;
  for (const listener of [...listeners]) listener();
  return () => {
    if (active !== controller) return;
    active = null;
    for (const listener of [...listeners]) listener();
  };
}

export function getActiveConversation(): ConversationController | null {
  return active;
}

export function subscribeActiveConversation(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useActiveConversation(): ConversationController | null {
  return useSyncExternalStore(subscribeActiveConversation, getActiveConversation, getActiveConversation);
}

export function messageCardId(emailId: Id): string {
  return `conv-message-${emailId}`;
}
