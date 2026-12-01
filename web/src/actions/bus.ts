import type { Id, PatchObject } from "@postern/jmap";

export type MailChange =
  | {
      kind: "patch";
      update: Readonly<Record<Id, PatchObject>>;
    }
  | { kind: "settled" };

type Listener = (change: MailChange) => void;

const listeners = new Set<Listener>();

export function subscribeMailChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishMailChange(change: MailChange): void {
  for (const listener of [...listeners]) {
    try {
      listener(change);
    } catch (err) {
      // eslint-disable-next-line no-console -- A throwing listener must not stop the others; the error has nowhere else to go.
      console.error(err);
    }
  }
}

const pending = new Set<{ update: Readonly<Record<Id, PatchObject>> }>();

export function publishPending(update: Readonly<Record<Id, PatchObject>>): () => void {
  const entry = { update };
  pending.add(entry);
  publishMailChange({ kind: "patch", update });
  return () => {
    pending.delete(entry);
  };
}

export function pendingPatches(): Readonly<Record<Id, PatchObject>>[] {
  return [...pending].map((entry) => entry.update);
}

export function clearPendingPatches(): void {
  pending.clear();
}
