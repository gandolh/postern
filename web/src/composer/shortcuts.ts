import { getActiveConversation } from "../conversation/registry";
import type { ComposeMode, ComposeOptions } from "./compose";
import { getComposer } from "./registry";

export const COMPOSER_ATTR = "data-compose-key";

export function composeNew(options: ComposeOptions = {}): boolean {
  const store = getComposer();
  if (!store) return false;
  store.open({ ...options, mode: "new" });
  return true;
}

export function composeFromConversation(mode: Exclude<ComposeMode, "new">): boolean {
  const conversation = getActiveConversation();
  if (!conversation) return false;
  if (mode === "reply") conversation.reply();
  else if (mode === "replyAll") conversation.replyAll();
  else conversation.forward();
  return true;
}

export function composerKeyOf(target: EventTarget | Element | null): string | null {
  const el = target instanceof Element ? target : null;
  return el?.closest(`[${COMPOSER_ATTR}]`)?.getAttribute(COMPOSER_ATTR) ?? null;
}

export function sendFocusedComposer(): boolean {
  const store = getComposer();
  const key = composerKeyOf(document.activeElement);
  if (!store || !key) return false;
  return store.get(key)?.requestSend() ?? false;
}

export function isTypingInComposer(target: EventTarget | null): boolean {
  return composerKeyOf(target) !== null;
}
