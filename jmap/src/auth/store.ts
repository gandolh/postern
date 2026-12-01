export interface StoredSession {
  refreshToken: string;
  username: string;
  name?: string;
  lastActivity: number;
}

export interface SessionStore {
  load(): StoredSession | undefined;
  save(session: StoredSession): void;
  clear(): void;
}

export function memorySessionStore(initial?: StoredSession): SessionStore & { current: StoredSession | undefined } {
  const store = {
    current: initial,
    load: () => (store.current ? { ...store.current } : undefined),
    save: (session: StoredSession) => {
      store.current = { ...session };
    },
    clear: () => {
      store.current = undefined;
    },
  };
  return store;
}
