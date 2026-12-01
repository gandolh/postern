import { setAlwaysDisplayImages } from "../render/allowance";
import { setUndoSendDelay } from "../send/undoDelay";
import { isRecord, readRaw, writeRaw } from "./storage";

export const PREFS_VERSION = 1;
export const UNDO_SEND_SECONDS = [5, 10, 20, 30] as const;
export type UndoSendSeconds = (typeof UNDO_SEND_SECONDS)[number];
export type ImagesPreference = "ask" | "always";
export const SWIPE_ACTIONS = ["archive", "delete", "read", "none"] as const;
export type SwipeAction = (typeof SWIPE_ACTIONS)[number];

export interface AccountPrefs {
  undoSendSeconds: UndoSendSeconds;
  images: ImagesPreference;
  shortcuts: boolean;
  defaultIdentityId: string | null;
  swipeLeft: SwipeAction;
  swipeRight: SwipeAction;
  conversationView: boolean;
}

export const DEFAULT_PREFS: Readonly<AccountPrefs> = Object.freeze({
  undoSendSeconds: 5,
  images: "ask",
  shortcuts: true,
  defaultIdentityId: null,
  swipeLeft: "archive",
  swipeRight: "archive",
  conversationView: true,
});

function swipeAction(value: unknown, fallback: SwipeAction): SwipeAction {
  return SWIPE_ACTIONS.find((a) => a === value) ?? fallback;
}

const PREFIX = "postern.prefs.";
const LAST = "postern.prefs.lastAccount";

let account: string | null = null;
let current: AccountPrefs = { ...DEFAULT_PREFS };
const listeners = new Set<(prefs: AccountPrefs) => void>();

function key(username: string): string {
  return `${PREFIX}${username.toLowerCase()}`;
}

export function normalise(raw: unknown): AccountPrefs {
  if (!isRecord(raw) || raw["version"] !== PREFS_VERSION) return { ...DEFAULT_PREFS };
  const undo = raw["undoSendSeconds"];
  const images = raw["images"];
  const shortcuts = raw["shortcuts"];
  const identity = raw["defaultIdentityId"];
  const conversationView = raw["conversationView"];
  return {
    undoSendSeconds: UNDO_SEND_SECONDS.find((s) => s === undo) ?? DEFAULT_PREFS.undoSendSeconds,
    images: images === "ask" || images === "always" ? images : DEFAULT_PREFS.images,
    shortcuts: typeof shortcuts === "boolean" ? shortcuts : DEFAULT_PREFS.shortcuts,
    defaultIdentityId: typeof identity === "string" && identity !== "" ? identity : null,
    swipeLeft: swipeAction(raw["swipeLeft"], DEFAULT_PREFS.swipeLeft),
    swipeRight: swipeAction(raw["swipeRight"], DEFAULT_PREFS.swipeRight),
    conversationView: typeof conversationView === "boolean" ? conversationView : DEFAULT_PREFS.conversationView,
  };
}

function apply(): void {
  setUndoSendDelay(current.undoSendSeconds * 1000);
  setAlwaysDisplayImages(current.images === "always");
}

function lastAccount(): string | null {
  const raw = readRaw(LAST);
  return typeof raw === "string" && raw !== "" ? raw : null;
}

export function setPrefsAccount(username: string | null): void {
  if (username !== null) writeRaw(LAST, username.toLowerCase());
  account = username === null ? null : username.toLowerCase();
  current = account === null ? { ...DEFAULT_PREFS } : normalise(readRaw(key(account)));
  apply();
  for (const l of [...listeners]) l(current);
}

export function getPrefs(): AccountPrefs {
  return current;
}

export function setPrefs(patch: Partial<AccountPrefs>): void {
  const next = normalise({ version: PREFS_VERSION, ...current, ...patch });
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  if (account !== null) writeRaw(key(account), { version: PREFS_VERSION, ...current });
  apply();
  for (const l of [...listeners]) l(current);
}

export function subscribePrefs(listener: (prefs: AccountPrefs) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function startPrefs(): void {
  if (account === null) {
    const last = lastAccount();
    if (last !== null) {
      account = last;
      current = normalise(readRaw(key(last)));
      apply();
    }
  }
}

export function resetPrefs(): void {
  account = null;
  current = { ...DEFAULT_PREFS };
  apply();
}

export function getShortcutsEnabled(): boolean {
  return current.shortcuts;
}

export function setShortcutsEnabled(on: boolean): void {
  setPrefs({ shortcuts: on });
}

export function subscribeShortcutsEnabled(listener: (enabled: boolean) => void): () => void {
  let last = current.shortcuts;
  return subscribePrefs((p) => {
    if (p.shortcuts !== last) {
      last = p.shortcuts;
      listener(last);
    }
  });
}

export function getDefaultIdentityId(): string | null {
  return current.defaultIdentityId;
}

export function getSwipeActions(): { left: SwipeAction; right: SwipeAction } {
  return { left: current.swipeLeft, right: current.swipeRight };
}
