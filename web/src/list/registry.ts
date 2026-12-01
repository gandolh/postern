import type { StateChange } from "@postern/jmap";
import { useSyncExternalStore } from "react";
import type { ListController } from "./controller";
import type { ListStore } from "./listStore";

const stores = new Set<ListStore>();

export function registerListStore(store: ListStore): () => void {
  stores.add(store);
  return () => {
    stores.delete(store);
  };
}

export function mountedListStores(): readonly ListStore[] {
  return [...stores];
}

export function applyListStateChange(change: StateChange): Promise<void> {
  return Promise.all([...stores].map((s) => s.applyStateChange(change))).then(() => undefined);
}

let active: ListController | null = null;
const listeners = new Set<() => void>();

export function setActiveList(controller: ListController): () => void {
  active = controller;
  for (const listener of [...listeners]) listener();
  return () => {
    if (active !== controller) return;
    active = null;
    for (const listener of [...listeners]) listener();
  };
}

export function getActiveList(): ListController | null {
  return active;
}

export function subscribeActiveList(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useActiveList(): ListController | null {
  return useSyncExternalStore(subscribeActiveList, getActiveList, getActiveList);
}
