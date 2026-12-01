const REPLY = /^\s*re\s*(?:\[\d+\])?\s*:/i;
const FORWARD = /^\s*(?:fwd?|fw)\s*(?:\[\d+\])?\s*:/i;
const ANY_PREFIX = /^\s*(?:(?:re|fwd?|fw|aw|sv|antw|rif|odp|tr|wg|enc|rv|vs)\s*(?:\[\d+\])?\s*:|\[[^\]]*\])\s*/i;

export function replySubject(subject: string | null | undefined): string {
  const s = (subject ?? "").trim();
  if (REPLY.test(s)) return s;
  return s ? `Re: ${s}` : "Re:";
}

export function forwardSubject(subject: string | null | undefined): string {
  const s = (subject ?? "").trim();
  if (FORWARD.test(s)) return s;
  return s ? `Fwd: ${s}` : "Fwd:";
}

export function baseSubject(subject: string | null | undefined): string {
  let s = (subject ?? "").trim();
  for (;;) {
    const next = s.replace(ANY_PREFIX, "");
    if (next === s) break;
    s = next;
  }
  return s.replace(/\s+/g, " ").trim();
}
