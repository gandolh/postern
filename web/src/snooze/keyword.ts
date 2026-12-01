export const SNOOZED_LABEL = "Snoozed";
export const WOKEN = "$woken";

const PREFIX = "$snoozed-";
const PATTERN = /^\$snoozed-(\d{4})(\d{2})(\d{2})t(\d{2})(\d{2})z$/i;

export function snoozeKeyword(at: Date): string {
  const minute = new Date(Math.ceil(at.getTime() / 60_000) * 60_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${PREFIX}${minute.getUTCFullYear()}${p(minute.getUTCMonth() + 1)}${p(minute.getUTCDate())}T${p(minute.getUTCHours())}${p(minute.getUTCMinutes())}Z`;
}

export function parseSnoozeKeyword(keyword: string): Date | null {
  const m = PATTERN.exec(keyword);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi));
  return Number.isNaN(at.getTime()) || at.getUTCMonth() !== mo - 1 ? null : at;
}

export function isSnoozeKeyword(keyword: string): boolean {
  return keyword.toLowerCase().startsWith(PREFIX);
}

export function snoozeKeywordsOf(message: { keywords: Readonly<Record<string, true>> }): string[] {
  return Object.keys(message.keywords).filter(isSnoozeKeyword);
}

export function snoozedUntil(messages: readonly { keywords: Readonly<Record<string, true>> }[]): Date | null {
  let best: Date | null = null;
  for (const m of messages) {
    for (const k of snoozeKeywordsOf(m)) {
      const at = parseSnoozeKeyword(k);
      if (at && (!best || at < best)) best = at;
    }
  }
  return best;
}
