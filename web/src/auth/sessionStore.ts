import type { SessionStore, StoredSession } from "@postern/jmap";

export const SESSION_KEY = "postern.session";
const VERSION = 1;

function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

function parse(raw: string | null): StoredSession | undefined {
  if (!raw) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const v = value as Record<string, unknown>;
  if (v["version"] !== VERSION) return undefined;
  const { refreshToken, username, name, lastActivity } = v;
  if (typeof refreshToken !== "string" || !refreshToken || typeof username !== "string" || !username) return undefined;
  if (typeof lastActivity !== "number" || !Number.isFinite(lastActivity)) return undefined;
  return { refreshToken, username, lastActivity, ...(typeof name === "string" && name ? { name } : {}) };
}

export const browserSessionStore: SessionStore = {
  load() {
    try {
      return parse(storage()?.getItem(SESSION_KEY) ?? null);
    } catch {
      return undefined;
    }
  },
  save(session) {
    try {
      storage()?.setItem(SESSION_KEY, JSON.stringify({ version: VERSION, ...session }));
    } catch {
      // Full or disabled: the next reload signs in with the password.
    }
  },
  clear() {
    try {
      storage()?.removeItem(SESSION_KEY);
    } catch {
      // As above.
    }
  },
};
