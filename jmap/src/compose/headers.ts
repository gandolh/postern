import type { Email } from "../types/mail.js";

export type ThreadingSource = Pick<Email, "messageId" | "inReplyTo" | "references">;

export interface ThreadingHeaders {
  inReplyTo: string[] | null;
  references: string[] | null;
}

/** References lists past this many ids keep the first and the newest (RFC 5322 suggests trimming, Gmail does). */
export const MAX_REFERENCES = 20;

export function threadingHeaders(original: ThreadingSource): ThreadingHeaders {
  const own = (original.messageId ?? []).filter(Boolean);
  const parents = original.references?.length
    ? original.references
    : original.inReplyTo?.length === 1
      ? original.inReplyTo
      : [];
  const seen = new Set<string>();
  const all: string[] = [];
  for (const id of [...parents, ...own]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    all.push(id);
  }
  const references =
    all.length > MAX_REFERENCES ? [all[0] as string, ...all.slice(all.length - (MAX_REFERENCES - 1))] : all;
  return {
    inReplyTo: own.length ? [own[0] as string] : null,
    references: references.length ? references : null,
  };
}

export function newMessageId(fromEmail: string, unique: string): string {
  const at = fromEmail.lastIndexOf("@");
  const domain = at >= 0 && at < fromEmail.length - 1 ? fromEmail.slice(at + 1) : "postern.invalid";
  const local = unique.replace(/[^A-Za-z0-9.-]/g, "").replace(/^\.+|\.+$/g, "") || "postern";
  return `${local}@${domain.toLowerCase()}`;
}
