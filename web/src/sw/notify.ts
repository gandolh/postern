import { describeNewMail, NEW_MAIL_TAG, type NoticeMessage } from "../notify/show";
import {
  isNotificationHash,
  OPEN,
  PUSH_VERIFICATION,
  type OpenMessage,
  type PushVerificationMessage,
} from "./protocol";

export type PushPayload =
  | { kind: "verification"; message: PushVerificationMessage }
  | { kind: "mail"; messages: NoticeMessage[] }
  | { kind: "delivery" }
  | { kind: "quiet" }
  | { kind: "unknown" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function addressList(value: unknown): NoticeMessage["from"] {
  if (!Array.isArray(value)) return null;
  const list = value
    .filter(isRecord)
    .flatMap((a) =>
      typeof a["email"] === "string"
        ? [{ email: a["email"], name: typeof a["name"] === "string" ? a["name"] : null }]
        : [],
    );
  return list.length ? list : null;
}

export function parsePushPayload(data: unknown): PushPayload {
  if (!isRecord(data)) return { kind: "unknown" };
  switch (data["@type"]) {
    case "PushVerification": {
      const id = data["pushSubscriptionId"];
      const code = data["verificationCode"];
      if (typeof id !== "string" || typeof code !== "string") return { kind: "unknown" };
      return {
        kind: "verification",
        message: { type: PUSH_VERIFICATION, pushSubscriptionId: id, verificationCode: code },
      };
    }
    case "EmailPush": {
      const emails = Array.isArray(data["emails"]) ? data["emails"].filter(isRecord) : [];
      const messages = emails.flatMap((e) =>
        typeof e["threadId"] === "string"
          ? [
              {
                threadId: e["threadId"],
                from: addressList(e["from"]),
                subject: typeof e["subject"] === "string" ? e["subject"] : null,
              },
            ]
          : [],
      );
      return messages.length ? { kind: "mail", messages } : { kind: "delivery" };
    }
    case "StateChange": {
      const changed = isRecord(data["changed"]) ? Object.values(data["changed"]) : [];
      return changed.some((types) => isRecord(types) && "EmailDelivery" in types)
        ? { kind: "delivery" }
        : { kind: "quiet" };
    }
    default:
      return { kind: "unknown" };
  }
}

export interface WorkerNotification {
  title: string;
  options: NotificationOptions & { data: { hash: string } };
}

export function hashFor(threadId: string | undefined): string {
  const hash = threadId ? `#inbox/${threadId}` : "#inbox";
  return isNotificationHash(hash) ? hash : "#inbox";
}

export function notificationsFor(payload: PushPayload, images: { icon: string; badge: string }): WorkerNotification[] {
  const base = { icon: images.icon, badge: images.badge };
  switch (payload.kind) {
    case "mail":
      return describeNewMail(payload.messages).map((n) => ({
        title: n.title,
        options: {
          ...base,
          ...(n.body !== undefined ? { body: n.body } : {}),
          tag: n.tag,
          data: { hash: hashFor(n.threadId) },
        },
      }));
    case "delivery":
    case "unknown":
      return [
        {
          title: "New mail in Postern",
          options: {
            ...base,
            tag: NEW_MAIL_TAG,
            renotify: true,
            data: { hash: "#inbox" },
          } as WorkerNotification["options"],
        },
      ];
    default:
      return [];
  }
}

export interface WindowLike {
  url: string;
  visibilityState: DocumentVisibilityState;
  focused: boolean;
}

export function appWindows<T extends WindowLike>(windows: readonly T[], origin: string, scope: string): T[] {
  return windows.filter((w) => {
    try {
      const url = new URL(w.url);
      return url.origin === origin && url.pathname.startsWith(scope);
    } catch {
      return false;
    }
  });
}

export function anyVisible(windows: readonly WindowLike[]): boolean {
  return windows.some((w) => w.visibilityState === "visible" || w.focused);
}

export function windowForClick<T extends WindowLike>(windows: readonly T[]): T | null {
  return windows.find((w) => w.focused) ?? windows.find((w) => w.visibilityState === "visible") ?? windows[0] ?? null;
}

export function clickHash(data: unknown): string {
  const hash = isRecord(data) ? data["hash"] : undefined;
  return typeof hash === "string" && isNotificationHash(hash) ? hash : "#inbox";
}

export function openMessage(hash: string): OpenMessage {
  return { type: OPEN, hash };
}
