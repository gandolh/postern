import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useJmap } from "../auth";
import type { LabelRoute } from "../shell/router";
import { LabelsStore, resolveLabelRoute, type LabelsSnapshot, type ResolvedLabel } from "./labelsStore";

const LabelsContext = createContext<LabelsStore | null>(null);

export function LabelsProvider({ children }: { children: ReactNode }) {
  const client = useJmap();
  const [store] = useState(() => new LabelsStore(client, () => client.accountId));
  return createElement(LabelsStoreProvider, { store, children });
}

export interface LabelsStoreProviderProps {
  store: LabelsStore;
  children: ReactNode;
}

export function LabelsStoreProvider({ store, children }: LabelsStoreProviderProps) {
  useEffect(() => {
    store.activate();
    void store.sync();
    const refresh = () => void store.sync();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      store.dispose();
    };
  }, [store]);

  return createElement(LabelsContext.Provider, { value: store }, children);
}

export function useLabelsStore(): LabelsStore {
  const store = useContext(LabelsContext);
  if (!store) throw new Error("useLabelsStore must be used inside <LabelsProvider> (the shell renders it)");
  return store;
}

export interface LabelsView extends LabelsSnapshot {
  store: LabelsStore;
}

export function useLabels(): LabelsView {
  const store = useLabelsStore();
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return useMemo(() => ({ ...snapshot, store }), [snapshot, store]);
}

export function useResolvedLabel(route: LabelRoute): ResolvedLabel | null {
  const labels = useLabels();
  return useMemo(() => (labels.status === "loading" ? null : resolveLabelRoute(route, labels)), [labels, route]);
}
