import type { InboxMessage } from "./detector";

export interface NotifyDeps {
  /**
   * Shows a notification: the Notification constructor, or the service
   * worker's showNotification (Android has no constructor). options.data.hash
   * is the route a click opens, for the worker's notificationclick.
   */
  create: (title: string, options: NotificationOptions) => { onclick: ((ev: Event) => void) | null; close(): void };
  permission: () => NotificationPermission | "unsupported";
  watchingInbox: () => boolean;
  focusWindow: () => void;
  openConversation: (threadId: string) => void;
  icon?: string;
}

export const MAX_SEPARATE = 3;

export const NEW_MAIL_TAG = "postern-new-mail";

export interface NewMailNotice {
  title: string;
  body?: string;
  tag: string;
  threadId?: string;
}

export type NoticeMessage = Pick<InboxMessage, "threadId" | "from" | "subject">;

function senderOf(m: NoticeMessage): string {
  const from = m.from?.[0];
  return from?.name?.trim() || from?.email || "Unknown sender";
}

export function describeNewMail(messages: readonly NoticeMessage[]): NewMailNotice[] {
  if (messages.length === 0) return [];
  if (messages.length > MAX_SEPARATE) {
    const newest = messages[messages.length - 1]?.threadId;
    return [{ title: `${messages.length} new messages`, tag: NEW_MAIL_TAG, ...(newest ? { threadId: newest } : {}) }];
  }
  return messages.map((m) => ({
    title: senderOf(m),
    body: m.subject?.trim() || "(no subject)",
    tag: m.threadId,
    threadId: m.threadId,
  }));
}

export function notifyNewMail(messages: readonly InboxMessage[], deps: NotifyDeps): number {
  if (messages.length === 0 || deps.permission() !== "granted" || deps.watchingInbox()) return 0;
  const notices = describeNewMail(messages);
  for (const notice of notices) {
    const hash = notice.threadId ? `#inbox/${notice.threadId}` : "#inbox";
    const n = deps.create(notice.title, {
      ...(notice.body !== undefined ? { body: notice.body } : {}),
      tag: notice.tag,
      icon: deps.icon,
      data: { hash },
    });
    n.onclick = () => {
      deps.focusWindow();
      if (notice.threadId) deps.openConversation(notice.threadId);
      n.close();
    };
  }
  return notices.length;
}
