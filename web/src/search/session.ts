import type { JmapClient } from "@postern/jmap";
import { RecentSearches, type Sender } from "./suggestions";

export const SENDER_SAMPLE = 200;

export interface SearchSession {
  recent: RecentSearches;
  senders(): Promise<readonly Sender[]>;
}

const sessions = new WeakMap<object, SearchSession>();

export function searchSession(client: JmapClient): SearchSession {
  let session = sessions.get(client);
  if (!session) {
    const recent = new RecentSearches();
    let loaded: Promise<readonly Sender[]> | null = null;
    session = {
      recent,
      senders() {
        loaded ??= fetchSenders(client).catch(() => {
          loaded = null;
          return [];
        });
        return loaded;
      },
    };
    sessions.set(client, session);
  }
  return session;
}

export async function fetchSenders(client: JmapClient): Promise<Sender[]> {
  const { list } = await client.email.queryAndGet(
    { sort: [{ property: "receivedAt", isAscending: false }], limit: SENDER_SAMPLE },
    { properties: ["from"] },
  );
  const me = client.hasSession ? client.session.username.toLowerCase() : "";
  const seen = new Map<string, Sender>();
  for (const email of list) {
    for (const from of email.from ?? []) {
      const address = from.email.toLowerCase();
      if (!address || address === me || seen.has(address)) continue;
      seen.set(address, { name: from.name?.trim() || null, email: from.email });
    }
  }
  return [...seen.values()];
}
