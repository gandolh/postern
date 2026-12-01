import type { ComposerStore } from "./store";

let active: ComposerStore | null = null;

export function setActiveComposer(store: ComposerStore): () => void {
  active = store;
  return () => {
    if (active === store) active = null;
  };
}

export function getComposer(): ComposerStore | null {
  return active;
}
