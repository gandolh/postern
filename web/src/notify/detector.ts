export interface InboxMessage {
  id: string;
  threadId: string;
  receivedAt: string;
  from: readonly { name?: string | null; email: string }[] | null;
  subject: string | null;
  keywords?: Readonly<Record<string, boolean>>;
}

export class NewMailDetector {
  #seen = new Set<string>();
  #watermark = 0;
  #primed = false;

  reset(): void {
    this.#seen.clear();
    this.#watermark = 0;
    this.#primed = false;
  }

  observe(messages: readonly InboxMessage[]): InboxMessage[] {
    const fresh: InboxMessage[] = [];
    for (const m of messages) {
      const at = Date.parse(m.receivedAt);
      if (this.#primed && !this.#seen.has(m.id) && at > this.#watermark) {
        if (!m.keywords?.["$seen"] && !m.keywords?.["$draft"]) fresh.push(m);
      }
    }
    for (const m of messages) {
      this.#seen.add(m.id);
      const at = Date.parse(m.receivedAt);
      if (Number.isFinite(at) && at > this.#watermark) this.#watermark = at;
    }
    this.#primed = true;
    return fresh.sort((a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt));
  }
}
