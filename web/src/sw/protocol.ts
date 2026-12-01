export const PUSH_VERIFICATION = "postern:push-verification";
export const OPEN = "postern:open";
export const WILL_NOTIFY = "postern:will-notify";
export const SKIP_WAITING = "SKIP_WAITING";

export interface PushVerificationMessage {
  type: typeof PUSH_VERIFICATION;
  pushSubscriptionId: string;
  verificationCode: string;
}

export interface OpenMessage {
  type: typeof OPEN;
  hash: string;
}

export interface WillNotifyMessage {
  type: typeof WILL_NOTIFY;
}

export type WorkerMessage = PushVerificationMessage | OpenMessage | WillNotifyMessage;

export function readWorkerMessage(data: unknown): WorkerMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const m = data as Record<string, unknown>;
  switch (m["type"]) {
    case PUSH_VERIFICATION:
      return typeof m["pushSubscriptionId"] === "string" && typeof m["verificationCode"] === "string"
        ? {
            type: PUSH_VERIFICATION,
            pushSubscriptionId: m["pushSubscriptionId"],
            verificationCode: m["verificationCode"],
          }
        : null;
    case OPEN:
      return typeof m["hash"] === "string" && isNotificationHash(m["hash"]) ? { type: OPEN, hash: m["hash"] } : null;
    case WILL_NOTIFY:
      return { type: WILL_NOTIFY };
    default:
      return null;
  }
}

export function isNotificationHash(hash: string): boolean {
  return /^#inbox(\/[A-Za-z0-9_-]{1,255})?$/.test(hash);
}

export interface MessageSourceLike {
  type?: string;
  url?: string;
  frameType?: string;
}

export function mayRequestUpdate(source: unknown, origin: string, scope: string): boolean {
  if (typeof source !== "object" || source === null) return false;
  const s = source as MessageSourceLike;
  if (s.type !== "window" || s.frameType !== "top-level" || typeof s.url !== "string") return false;
  try {
    const url = new URL(s.url);
    return url.origin === origin && url.pathname.startsWith(scope);
  } catch {
    return false;
  }
}
