export interface SuggestionQuery {
  input: string;
  token: string;
  tokenStart: number;
  negation: "" | "-";
  operator: string | null;
  rest: string;
}

export interface Suggestion {
  key: string;
  label: string;
  detail?: string;
  text: string;
  submit?: boolean;
}

export interface SuggestionSource {
  id: string;
  heading: string;
  suggest(query: SuggestionQuery, signal: AbortSignal): Suggestion[] | Promise<Suggestion[]>;
}

export function suggestionQuery(input: string): SuggestionQuery {
  let tokenStart = 0;
  let inQuote = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charAt(i);
    if (ch === '"') inQuote = !inQuote;
    else if (/\s/.test(ch) && !inQuote) tokenStart = i + 1;
  }
  const token = input.slice(tokenStart);
  const negation = token.startsWith("-") ? "-" : "";
  const body = token.slice(negation.length);
  const match = /^([A-Za-z_][A-Za-z0-9_]*):(.*)$/s.exec(body);
  const operator = match?.[1]?.toLowerCase() ?? null;
  const rest = (match?.[2] ?? body).replace(/"/g, "");
  return { input, token, tokenStart, negation, operator, rest };
}

export function replaceToken(query: SuggestionQuery, replacement: string): string {
  return query.input.slice(0, query.tokenStart) + replacement;
}

export function quoteArg(value: string): string {
  return /[\s(){}"]/.test(value) ? `"${value.replace(/"/g, "")}"` : value;
}

const fold = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();

export class RecentSearches {
  readonly #list: string[] = [];
  readonly #max: number;

  constructor(max = 10) {
    this.#max = max;
  }

  add(query: string): void {
    const q = query.trim();
    if (!q) return;
    const at = this.#list.indexOf(q);
    if (at >= 0) this.#list.splice(at, 1);
    this.#list.unshift(q);
    this.#list.length = Math.min(this.#list.length, this.#max);
  }

  get all(): readonly string[] {
    return this.#list;
  }
}

export function recentSearchSource(recent: RecentSearches, limit = 5): SuggestionSource {
  return {
    id: "recent",
    heading: "Recent searches",
    suggest(q) {
      const typed = q.input.trim().toLowerCase();
      return recent.all
        .filter((s) => s.toLowerCase() !== typed && (typed === "" || s.toLowerCase().includes(typed)))
        .slice(0, limit)
        .map((s) => ({ key: s, label: s, text: s, submit: true }));
    },
  };
}

export interface SuggestibleLabel {
  path: string;
  system: boolean;
}

const SYSTEM_WORD: Record<string, string> = {
  inbox: "inbox",
  starred: "starred",
  sent: "sent",
  drafts: "drafts",
  spam: "spam",
  trash: "trash",
};

export function labelSource(getLabels: () => readonly SuggestibleLabel[], limit = 5): SuggestionSource {
  return {
    id: "labels",
    heading: "Labels",
    suggest(q) {
      if (q.operator !== null && q.operator !== "label" && q.operator !== "in") return [];
      if (q.operator === null && q.rest.length < 1) return [];
      if (q.token === "") return [];
      const needle = fold(q.rest);
      const out: Suggestion[] = [];
      for (const l of getLabels()) {
        const hay = fold(l.path);
        if (needle && !hay.includes(needle)) continue;
        const word = l.system ? SYSTEM_WORD[l.path.toLowerCase()] : undefined;
        if (l.system && !word) continue;
        const operator = word ? "in" : (q.operator ?? "label");
        const value = word ?? quoteArg(l.path);
        out.push({
          key: l.path,
          label: l.path,
          detail: `${operator}:${word ?? l.path}`,
          text: replaceToken(q, `${q.negation}${operator}:${value}`),
        });
        if (out.length >= limit) break;
      }
      return out;
    },
  };
}

export interface Sender {
  name: string | null;
  email: string;
}

export function senderSource(
  getSenders: () => Promise<readonly Sender[]> | readonly Sender[],
  limit = 5,
): SuggestionSource {
  return {
    id: "senders",
    heading: "People",
    async suggest(q) {
      const operator = q.operator;
      if (operator !== null && operator !== "from" && operator !== "to" && operator !== "cc" && operator !== "bcc")
        return [];
      if (operator === null && q.rest.length < 2) return [];
      const needle = q.rest.toLowerCase();
      const out: Suggestion[] = [];
      for (const s of await getSenders()) {
        if (needle && !s.email.toLowerCase().includes(needle) && !(s.name ?? "").toLowerCase().includes(needle))
          continue;
        out.push({
          key: s.email,
          label: s.name || s.email,
          detail: s.name ? s.email : undefined,
          text: replaceToken(q, `${q.negation}${operator ?? "from"}:${quoteArg(s.email)}`),
        });
        if (out.length >= limit) break;
      }
      return out;
    },
  };
}
