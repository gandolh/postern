import { useCallback, useSyncExternalStore } from "react";

const PREFIX = "postern.images.";
const memory = new Map<string, string[]>();
const listeners = new Set<() => void>();
let version = 0;
let alwaysDisplay = false;

/** Global "always display external images", set from the per-device prefs. Default off. */
export function setAlwaysDisplayImages(on: boolean): void {
  if (alwaysDisplay === on) return;
  alwaysDisplay = on;
  version++;
  for (const l of [...listeners]) l();
}

function key(account: string): string {
  return `${PREFIX}${account.toLowerCase()}`;
}

function read(account: string): string[] {
  try {
    const raw = window.localStorage.getItem(key(account));
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === "string");
    }
  } catch {
    // Storage unavailable or corrupt: fall back to this tab's memory.
  }
  return memory.get(account.toLowerCase()) ?? [];
}

function write(account: string, list: string[]): void {
  memory.set(account.toLowerCase(), list);
  try {
    window.localStorage.setItem(key(account), JSON.stringify(list));
  } catch {
    // Kept in memory only.
  }
  version++;
  for (const l of [...listeners]) l();
}

export function imageAllowanceList(account: string): string[] {
  return read(account);
}

export function dmarcPassed(authResults: readonly string[], sender: string): boolean {
  const top = authResults[0];
  if (!top) return false;
  // Comments (RFC 5322, nestable) say nothing that counts; resinfo entries are ";"-separated after the authserv-id.
  let text = top;
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(/\([^()]*\)/g, " ");
  }
  const entries = text
    .split(";")
    .slice(1)
    .map((e) => e.trim());
  const dmarc = entries.find((e) => /^dmarc\s*=/i.test(e));
  if (!dmarc) return false;
  const result = /^dmarc\s*=\s*([a-z]+)/i.exec(dmarc)?.[1]?.toLowerCase();
  if (result !== "pass") return false;
  const headerFrom = /(?:^|\s)header\.from\s*=\s*"?([^\s";]+)"?/i.exec(dmarc)?.[1]?.toLowerCase();
  const domain = sender.slice(sender.lastIndexOf("@") + 1).toLowerCase();
  return headerFrom === undefined || headerFrom.slice(headerFrom.lastIndexOf("@") + 1) === domain;
}

export function allowsImagesFrom(account: string, sender: string, authResults: readonly string[] = []): boolean {
  if (alwaysDisplay) return true;
  return read(account).includes(sender.toLowerCase()) && dmarcPassed(authResults, sender);
}

export function allowImagesFrom(account: string, sender: string): void {
  const list = read(account);
  const s = sender.toLowerCase();
  if (!list.includes(s)) write(account, [...list, s].sort());
}

export function forgetImagesFrom(account: string, sender: string): void {
  write(
    account,
    read(account).filter((s) => s !== sender.toLowerCase()),
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(PREFIX)) {
      version++;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const getVersion = () => version;

export function useImageAllowance(account: string): {
  allows: (sender: string, authResults: readonly string[]) => boolean;
  allow: (sender: string) => void;
} {
  const v = useSyncExternalStore(subscribe, getVersion, getVersion);
  const allows = useCallback(
    (sender: string, authResults: readonly string[]) => allowsImagesFrom(account, sender, authResults),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [account, v],
  );
  const allow = useCallback((sender: string) => allowImagesFrom(account, sender), [account]);
  return { allows, allow };
}
