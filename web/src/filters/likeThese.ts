import { emptyCriteria, type EmailAddress, type FilterCriteria } from "@postern/jmap";
import { navigate } from "../shell/router";

let pending: FilterCriteria | null = null;
const listeners = new Set<() => void>();

export function openFilterEditor(criteria: Partial<FilterCriteria>): void {
  pending = { ...emptyCriteria(), ...criteria };
  for (const l of listeners) l();
  navigate({ kind: "settings", section: "filters" });
}

export function takePendingCriteria(): FilterCriteria | null {
  const c = pending;
  pending = null;
  return c;
}

export function subscribePendingCriteria(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function sendersOf(messages: readonly { from?: readonly EmailAddress[] | null }[], me: string): string[] {
  const out: string[] = [];
  const mine = me.toLowerCase();
  for (const m of messages) {
    const email = m.from?.[0]?.email?.trim().toLowerCase();
    if (email && email !== mine && !out.includes(email)) out.push(email);
    if (out.length >= 20) break;
  }
  return out;
}

export function filterMessagesLike(messages: readonly { from?: readonly EmailAddress[] | null }[], me: string): void {
  openFilterEditor({ from: sendersOf(messages, me) });
}
