import type { EmailAddress, Id } from "@postern/jmap";
import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onBeforeSignOut, useAccount, useJmap } from "../auth";
import { useLabelsStore } from "../labels/useLabels";
import { getDefaultIdentityId } from "../prefs";
import { useToast } from "../components/ui/Toast";
import { recipientSource } from "./recipients";
import { setActiveComposer } from "./registry";
import { ComposerStore } from "./store";

export type ComposeMode = "new" | "reply" | "replyAll" | "forward";

export interface ComposeOptions {
  mode?: ComposeMode;
  emailId?: Id;
  threadId?: Id;
  draftId?: Id;
  to?: EmailAddress[];
  cc?: EmailAddress[];
  bcc?: EmailAddress[];
  subject?: string;
  body?: string;
  display?: "docked" | "fullscreen" | "inline";
}

export interface ComposeApi {
  open(options?: ComposeOptions): void;
}

const NOOP: ComposeApi = { open: () => {} };

const ComposeContext = createContext<ComposeApi>(NOOP);
const StoreContext = createContext<ComposerStore | null>(null);

export function ComposerProvider({ children }: { children: ReactNode }) {
  const client = useJmap();
  const account = useAccount();
  const labels = useLabelsStore();
  const toast = useToast();
  const [store] = useState(
    () =>
      new ComposerStore({
        client,
        username: account.username,
        labels,
        toast,
        recipients: recipientSource(client),
        defaultIdentityId: getDefaultIdentityId,
      }),
  );
  useEffect(() => {
    store.activate();
    const unset = setActiveComposer(store);
    const offSignOut = onBeforeSignOut(() => store.flushForSignOut());
    return () => {
      offSignOut();
      unset();
      store.dispose();
    };
  }, [store]);
  const api = useMemo<ComposeApi>(() => ({ open: (options) => void store.open(options) }), [store]);
  return createElement(
    StoreContext.Provider,
    { value: store },
    createElement(ComposeContext.Provider, { value: api }, children),
  );
}

export function useCompose(): ComposeApi {
  return useContext(ComposeContext);
}

export function useComposerStore(): ComposerStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useComposerStore must be used inside <ComposerProvider>");
  return store;
}

export function useOptionalComposerStore(): ComposerStore | null {
  return useContext(StoreContext);
}
