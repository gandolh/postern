import { useCallback, useSyncExternalStore } from "react";

const KEY_PREFIX = "postern.desktopNotifications.";

let account = "";
const listeners = new Set<() => void>();
const memory = new Map<string, boolean>();

export function setNotifyAccount(username: string): void {
  if (username === account) return;
  account = username;
  emit();
}

function emit(): void {
  for (const l of [...listeners]) l();
}

function read(who: string): boolean {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + who);
    if (raw !== null) return raw === "1";
  } catch {
    // Storage blocked: fall back to this page's memory.
  }
  return memory.get(who) ?? false;
}

function write(who: string, on: boolean): void {
  memory.set(who, on);
  try {
    localStorage.setItem(KEY_PREFIX + who, on ? "1" : "0");
  } catch {
    // Ignore: the setting then lasts until the page closes.
  }
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

export function getDesktopNotifications(): boolean {
  return account !== "" && read(account);
}

export async function setDesktopNotifications(on: boolean): Promise<boolean> {
  if (account === "") return false;
  let value = on;
  if (on) {
    if (typeof Notification === "undefined") value = false;
    else if (Notification.permission === "default") {
      try {
        value = (await Notification.requestPermission()) === "granted";
      } catch {
        value = false;
      }
    } else value = Notification.permission === "granted";
  }
  write(account, value);
  emit();
  return value;
}

export function subscribeDesktopNotifications(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useDesktopNotifications(): {
  enabled: boolean;
  permission: NotificationPermission | "unsupported";
  setEnabled: (on: boolean) => Promise<boolean>;
} {
  const enabled = useSyncExternalStore(subscribeDesktopNotifications, getDesktopNotifications, () => false);
  const permission = notificationPermission();
  const setEnabled = useCallback((on: boolean) => setDesktopNotifications(on), []);
  return { enabled, permission, setEnabled };
}
