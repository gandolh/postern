import type { Id } from "../types/core.js";
import type { ContactCard } from "../types/contacts.js";

export interface ContactDraft {
  name: string;
  emails: string[];
  phones: string[];
  note: string;
}

export interface ContactAddress {
  cardId: Id;
  name: string | null;
  email: string;
}

export function isGroup(card: ContactCard): boolean {
  return card.kind === "group";
}

export function contactName(card: ContactCard): string {
  const full = card.name?.full?.trim();
  if (full) return full;
  const parts = (card.name?.components ?? [])
    .filter((c) => c.kind === "given" || c.kind === "given2" || c.kind === "surname" || c.kind === "surname2")
    .map((c) => c.value.trim())
    .filter(Boolean);
  if (parts.length > 0) return parts.join(" ");
  return contactEmails(card)[0] ?? "";
}

function ordered<T extends { pref?: number }>(map: Record<string, T> | undefined): T[] {
  const list = Object.values(map ?? {});
  return list
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (a.v.pref ?? 101) - (b.v.pref ?? 101) || a.i - b.i)
    .map(({ v }) => v);
}

export function contactEmails(card: ContactCard): string[] {
  return ordered(card.emails)
    .map((e) => e.address?.trim())
    .filter((a): a is string => !!a);
}

export function contactPhones(card: ContactCard): string[] {
  return ordered(card.phones)
    .map((p) => p.number?.trim())
    .filter((n): n is string => !!n);
}

export function contactNote(card: ContactCard): string {
  return Object.values(card.notes ?? {})
    .map((n) => n.note)
    .filter(Boolean)
    .join("\n\n");
}

export function contactDraft(card: ContactCard): ContactDraft {
  return {
    name: card.name?.full?.trim() ?? contactName(card),
    emails: contactEmails(card),
    phones: contactPhones(card),
    note: contactNote(card),
  };
}

function clean(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const v = raw.trim();
    const key = v.toLowerCase();
    if (v && !seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

function emailMap(emails: readonly string[]): Record<string, { "@type": "EmailAddress"; address: string }> {
  return Object.fromEntries(emails.map((address, i) => [`e${i + 1}`, { "@type": "EmailAddress" as const, address }]));
}

function phoneMap(phones: readonly string[]): Record<string, { "@type": "Phone"; number: string }> {
  return Object.fromEntries(phones.map((number, i) => [`p${i + 1}`, { "@type": "Phone" as const, number }]));
}

export function newContactUid(): string {
  return `urn:uuid:${globalThis.crypto.randomUUID()}`;
}

export function newContactCard(
  draft: ContactDraft,
  addressBookId: Id,
  uid: string = newContactUid(),
): Omit<ContactCard, "id"> {
  const emails = clean(draft.emails);
  const phones = clean(draft.phones);
  const note = draft.note.trim();
  const card: Omit<ContactCard, "id"> = {
    "@type": "Card",
    version: "1.0",
    uid,
    kind: "individual",
    addressBookIds: { [addressBookId]: true },
    name: { full: draft.name.trim() },
  };
  if (emails.length > 0) card.emails = emailMap(emails);
  if (phones.length > 0) card.phones = phoneMap(phones);
  if (note) card.notes = { n1: { "@type": "Note", note } };
  return card;
}

export function contactPatch(draft: ContactDraft): Record<string, unknown> {
  const emails = clean(draft.emails);
  const phones = clean(draft.phones);
  const note = draft.note.trim();
  return {
    name: { full: draft.name.trim() },
    emails: emails.length > 0 ? emailMap(emails) : null,
    phones: phones.length > 0 ? phoneMap(phones) : null,
    notes: note ? { n1: { "@type": "Note", note } } : null,
  };
}

export function groupMembers(group: ContactCard, cards: readonly ContactCard[]): ContactCard[] {
  const uids = new Set(Object.keys(group.members ?? {}));
  if (uids.size === 0) return [];
  return cards.filter((c) => !isGroup(c) && c.uid !== undefined && uids.has(c.uid));
}

export function contactAddresses(cards: readonly ContactCard[]): ContactAddress[] {
  const out: ContactAddress[] = [];
  for (const card of cards) {
    if (isGroup(card)) continue;
    const name = contactName(card);
    for (const email of contactEmails(card))
      out.push({
        cardId: card.id,
        name: name && name !== email ? name : null,
        email,
      });
  }
  return out;
}

export function findByAddress(cards: readonly ContactCard[], email: string): ContactCard | undefined {
  const key = email.trim().toLowerCase();
  return cards.find((c) => !isGroup(c) && contactEmails(c).some((e) => e.toLowerCase() === key));
}

export function groupAddresses(group: ContactCard, cards: readonly ContactCard[]): ContactAddress[] {
  const out: ContactAddress[] = [];
  for (const m of groupMembers(group, cards)) {
    const email = contactEmails(m)[0];
    if (!email) continue;
    const name = contactName(m);
    out.push({
      cardId: m.id,
      name: name && name !== email ? name : null,
      email,
    });
  }
  return out;
}
