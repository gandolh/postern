import { isRecord, readRaw, writeRaw } from "../prefs/storage";

const PREFIX = "postern.webPush.";

export interface WebPushChoice {
  on: boolean;
  verified: string | null;
}

const OFF: WebPushChoice = Object.freeze({ on: false, verified: null });

function key(username: string): string {
  return PREFIX + username.toLowerCase();
}

export function readChoice(username: string): WebPushChoice {
  const raw = readRaw(key(username));
  if (!isRecord(raw)) return OFF;
  return {
    on: raw["on"] === true,
    verified: typeof raw["verified"] === "string" && raw["verified"] !== "" ? raw["verified"] : null,
  };
}

export function writeChoice(username: string, patch: Partial<WebPushChoice>): WebPushChoice {
  const next = { ...readChoice(username), ...patch };
  writeRaw(key(username), next);
  return next;
}
