export type Provenance = "contact" | "other";

export interface Candidate {
  name: string | null;
  email: string;
  provenance: Provenance;
  count: number;
  last: number;
  viaGroup?: boolean;
}

const WORD_BREAK = /[\s.,'"()-]+/;
const LOCAL_BREAK = /[._+-]+/;

export function matchTier(c: Pick<Candidate, "name" | "email">, q: string): 0 | 1 | 2 | null {
  if (!q) return null;
  const email = c.email.toLowerCase();
  const name = (c.name ?? "").toLowerCase();
  if (email.startsWith(q) || name.startsWith(q)) return 0;
  if (name.split(WORD_BREAK).some((w) => w.startsWith(q))) return 1;
  const local = email.split("@")[0] ?? "";
  if (local.split(LOCAL_BREAK).some((w) => w.startsWith(q))) return 1;
  return q.length >= 3 && email.includes(q) ? 2 : null;
}

function compare(a: { c: Candidate; tier: number }, b: { c: Candidate; tier: number }): number {
  return (
    a.tier - b.tier ||
    Number(!!b.c.viaGroup) - Number(!!a.c.viaGroup) ||
    Number(a.c.provenance === "other") - Number(b.c.provenance === "other") ||
    b.c.count - a.c.count ||
    b.c.last - a.c.last ||
    (a.c.name ?? "").localeCompare(b.c.name ?? "") ||
    a.c.email.localeCompare(b.c.email)
  );
}

export function mergeCandidates(list: readonly Candidate[]): Candidate[] {
  const byEmail = new Map<string, Candidate>();
  for (const c of list) {
    const key = c.email.trim().toLowerCase();
    const known = byEmail.get(key);
    if (!known) {
      byEmail.set(key, { ...c });
      continue;
    }
    if (c.provenance === "contact" && known.provenance !== "contact") {
      known.provenance = "contact";
      if (c.name) known.name = c.name;
    } else if (!known.name && c.name) known.name = c.name;
    known.count = Math.max(known.count, c.count);
    known.last = Math.max(known.last, c.last);
    known.viaGroup = known.viaGroup || c.viaGroup;
  }
  return [...byEmail.values()];
}

export function rankCandidates(candidates: readonly Candidate[], query: string, limit: number): Candidate[] {
  const q = query.trim().toLowerCase();
  if (!q || limit <= 0) return [];
  const scored: { c: Candidate; tier: number }[] = [];
  for (const c of mergeCandidates(candidates)) {
    const tier = c.viaGroup ? 0 : matchTier(c, q);
    if (tier !== null) scored.push({ c, tier });
  }
  return scored
    .sort(compare)
    .slice(0, limit)
    .map((s) => s.c);
}
