import type { JmapClient } from "@postern/jmap";
import { createContext, useContext } from "react";

export interface Account {
  username: string;
  name?: string;
}

export interface SignedInSession {
  client: JmapClient;
  account: Account;
  signOut: () => Promise<void>;
}

export const SessionContext = createContext<SignedInSession | null>(null);

function useSignedIn(hook: string): SignedInSession {
  const value = useContext(SessionContext);
  if (!value)
    throw new Error(`${hook} must be used inside <SessionProvider>, which renders its children only when signed in`);
  return value;
}

export function useJmap(): JmapClient {
  return useSignedIn("useJmap").client;
}

export function useAccount(): Account {
  return useSignedIn("useAccount").account;
}

export function useSignOut(): () => Promise<void> {
  return useSignedIn("useSignOut").signOut;
}
