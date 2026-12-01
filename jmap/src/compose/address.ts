import type { EmailAddress } from "../types/mail.js";

export interface ParsedAddress {
  name: string | null;
  email: string;
  valid: boolean;
  raw: string;
}

// RFC 5322 dot-atom for the local part, letters of any script allowed
// (RFC 6531; no quoted local parts: nobody types them), and a domain of at
// least two labels with a letter-only top level.
const LOCAL = /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(?:\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*$/u;
const LABEL = /^[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u;
const TLD = /^(?:[\p{L}]{2,63}|xn--[a-z0-9-]{1,59})$/iu;

export function isValidEmail(email: string): boolean {
  if (email.length > 254) return false;
  const at = email.lastIndexOf("@");
  if (at <= 0 || at === email.length - 1) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !LOCAL.test(local)) return false;
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  if (!labels.every((l) => LABEL.test(l))) return false;
  return TLD.test(labels[labels.length - 1] as string);
}

export function splitAddressList(input: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  let angle = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i] as string;
    if (ch === "\\" && quoted && i + 1 < input.length) {
      current += ch + (input[++i] as string);
      continue;
    }
    if (ch === '"' && !angle) quoted = !quoted;
    else if (ch === "<" && !quoted) angle = true;
    else if (ch === ">" && !quoted) angle = false;
    if (!quoted && !angle && (ch === "," || ch === ";" || ch === "\n" || ch === "\r")) {
      if (current.trim()) out.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

function unquote(name: string): string {
  let n = name.trim();
  if (n.length >= 2 && n.startsWith('"') && n.endsWith('"')) n = n.slice(1, -1).replace(/\\(.)/g, "$1");
  else if (n.length >= 2 && n.startsWith("'") && n.endsWith("'")) n = n.slice(1, -1);
  return n.replace(/\s+/g, " ").trim();
}

export function parseAddress(text: string): ParsedAddress {
  const raw = text.trim();
  let name: string | null = null;
  let email = raw;
  const angle = /^(.*)<([^<>]*)>\s*$/s.exec(raw);
  if (angle) {
    name = unquote(angle[1] as string) || null;
    email = (angle[2] as string).trim();
  } else {
    const comment = /^(\S+@\S+)\s*\(([^()]*)\)\s*$/.exec(raw);
    if (comment) {
      email = comment[1] as string;
      name = unquote(comment[2] as string) || null;
    }
  }
  email = email.replace(/^mailto:/i, "").trim();
  return { name, email, valid: isValidEmail(email), raw };
}

export function parseAddressList(input: string): ParsedAddress[] {
  return splitAddressList(input).map(parseAddress);
}

export function addressKey(email: string): string {
  return email.trim().toLowerCase();
}

export function sameAddress(a: string, b: string): boolean {
  return addressKey(a) === addressKey(b);
}

export function dedupeAddresses(list: readonly EmailAddress[], exclude: Iterable<string> = []): EmailAddress[] {
  const seen = new Set<string>();
  for (const e of exclude) seen.add(addressKey(e));
  const out: EmailAddress[] = [];
  for (const a of list) {
    const key = addressKey(a.email);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ name: a.name, email: a.email.trim() });
  }
  return out;
}

const NEEDS_QUOTES = /[()<>[\]:;@\\,."]/;

export function formatAddress(address: EmailAddress): string {
  const name = address.name?.trim();
  if (!name) return address.email;
  const shown = NEEDS_QUOTES.test(name) ? `"${name.replace(/(["\\])/g, "\\$1")}"` : name;
  return `${shown} <${address.email}>`;
}
