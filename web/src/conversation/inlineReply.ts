import type { Id } from "@postern/jmap";
import { useSyncExternalStore, type ReactNode } from "react";

export interface InlineReplyContext {
  threadId: Id;
  lastMessageId: Id;
  messageIds: readonly Id[];
  subject: string;
}

export type InlineReplyRenderer = (context: InlineReplyContext) => ReactNode;

let renderer: InlineReplyRenderer | null = null;
const listeners = new Set<() => void>();

export function setInlineReplyRenderer(next: InlineReplyRenderer): () => void {
  renderer = next;
  for (const l of [...listeners]) l();
  return () => {
    if (renderer !== next) return;
    renderer = null;
    for (const l of [...listeners]) l();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const get = () => renderer;

export function useInlineReplyRenderer(): InlineReplyRenderer | null {
  return useSyncExternalStore(subscribe, get, get);
}

export function inlineReplySlotId(threadId: Id): string {
  return `conv-reply-${threadId}`;
}
