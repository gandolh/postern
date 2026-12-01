export type MailboxRef = "inbox" | "sent" | "drafts" | "junk" | "trash" | "archive" | `label:${string}`;

export const ROLES = ["inbox", "sent", "drafts", "junk", "trash", "archive"] as const;

export interface SeedEmail {
  account: "alice" | "bob";
  key: string;
  messageId: string;
  thread: string;
  mailboxes: MailboxRef[];
  keywords: string[];
  receivedAt: Date;
  build: () => string;
  hostile?: string;
}

export const ANCHOR = new Date("2026-10-01T09:00:00Z");

export function daysBefore(days: number, hour = 9, minute = 0): Date {
  const d = new Date(ANCHOR.getTime() - days * 86_400_000);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

export function at(iso: string): Date {
  return new Date(iso);
}
