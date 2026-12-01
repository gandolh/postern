import type { Id } from "../types/core.js";
import type { EmailFilter } from "../types/mail.js";

export interface SearchRoles {
  inbox?: Id;
  sent?: Id;
  drafts?: Id;
  junk?: Id;
  trash?: Id;
  archive?: Id;
}

export interface ParseSearchOptions {
  now: Date;
  labels: (name: string) => Id | undefined;
  roles: SearchRoles;
  utcOffsetMinutes?: number;
  me?: string;
}

export type SearchWarningKind =
  | "unknown-operator"
  | "unsupported"
  | "bad-value"
  | "empty-operator"
  | "unknown-label"
  | "missing-mailbox"
  | "unterminated-quote"
  | "unbalanced-parenthesis";

export interface SearchWarning {
  kind: SearchWarningKind;
  token: string;
  message: string;
}

export interface ParsedSearch {
  filter: EmailFilter | null;
  warnings: SearchWarning[];
  terms: string[];
  scope: "normal" | "trash" | "spam";
}

export interface AdvancedSearchFields {
  from?: string;
  to?: string;
  subject?: string;
  words?: string;
  notWords?: string;
  size?: { comparison: "larger" | "smaller"; amount: number; unit: "B" | "K" | "M" };
  dateWithin?: { days: number; date: string };
  label?: string;
  hasAttachment?: boolean;
}
