import type { Email, EmailAddress } from "../types/mail.js";
import { addressKey, dedupeAddresses } from "./address.js";

export type ReplyMode = "reply" | "replyAll";

export type ReplySource = Pick<Email, "from" | "to" | "cc" | "replyTo"> & Partial<Pick<Email, "bcc">>;

export interface ReplyRecipients {
  to: EmailAddress[];
  cc: EmailAddress[];
  bcc: EmailAddress[];
}

export function replyRecipients(original: ReplySource, mode: ReplyMode, me: Iterable<string>): ReplyRecipients {
  const mine = new Set([...me].map(addressKey));
  const isMine = (a: EmailAddress) => mine.has(addressKey(a.email));
  const from = original.from ?? [];
  const to = original.to ?? [];
  const cc = original.cc ?? [];
  const fromMe = from.length > 0 && from.every(isMine);

  let nextTo: EmailAddress[];
  let nextCc: EmailAddress[] = [];
  let nextBcc: EmailAddress[] = [];
  if (fromMe) {
    nextTo = to.length ? [...to] : cc.length ? [...cc] : [...from];
    if (mode === "replyAll") {
      nextCc = to.length ? [...cc] : [];
      nextBcc = [...(original.bcc ?? [])];
    }
  } else {
    const primary = original.replyTo?.length ? original.replyTo : from;
    nextTo = [...primary];
    if (mode === "replyAll") {
      nextTo.push(...to);
      nextCc = [...cc];
    }
  }

  const withoutMe = (list: EmailAddress[]) => list.filter((a) => !isMine(a));
  let finalTo = dedupeAddresses(withoutMe(nextTo));
  let finalCc = dedupeAddresses(
    withoutMe(nextCc),
    finalTo.map((a) => a.email),
  );
  const finalBcc = dedupeAddresses(
    withoutMe(nextBcc),
    [...finalTo, ...finalCc].map((a) => a.email),
  );
  if (finalTo.length === 0 && finalCc.length > 0) {
    finalTo = finalCc;
    finalCc = [];
  }
  if (finalTo.length === 0 && finalBcc.length === 0) finalTo = dedupeAddresses(nextTo);
  return { to: finalTo, cc: finalCc, bcc: finalBcc };
}

export function replyIdentityEmail(
  original: Partial<Pick<Email, "to" | "cc" | "bcc">>,
  mine: readonly string[],
): string | null {
  const keys = new Map(mine.map((m) => [addressKey(m), m]));
  for (const a of [...(original.to ?? []), ...(original.cc ?? []), ...(original.bcc ?? [])]) {
    const hit = keys.get(addressKey(a.email));
    if (hit) return hit;
  }
  return null;
}
