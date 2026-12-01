import { QueryStore, type JmapClient } from "@postern/jmap";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { ListStore, NEWEST_FIRST } from "./listStore";
import { registerListStore } from "./registry";
import type { ListQuery, ListSnapshot } from "./types";

export function queryKey(query: ListQuery, conversationView = true): string {
  return `${QueryStore.keyOf({ filter: query.filter, sort: query.sort ?? NEWEST_FIRST, collapseThreads: conversationView })}|${query.scope.kind}|${query.searchSnippets ? 1 : 0}`;
}

export interface UseListStoreOptions {
  conversationView?: boolean;
}

export function useListStore(
  client: JmapClient,
  query: ListQuery,
  options: UseListStoreOptions = {},
): { store: ListStore; snapshot: ListSnapshot } {
  const conversationView = options.conversationView ?? true;
  const key = queryKey(query, conversationView);
  const store = useMemo(
    () =>
      new ListStore(client, query, {
        accountId: () => (client.hasSession ? client.accountId : undefined),
        conversationView,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, key],
  );

  useEffect(() => {
    store.activate();
    store.start();
    const unregister = registerListStore(store);
    const refresh = () => void store.refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      unregister();
      store.dispose();
    };
  }, [store]);

  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { store, snapshot };
}
