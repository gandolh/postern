export type OutboxStatus = "held" | "sending";

export interface OutboxEntry {
  key: string;
  label: string;
  status: OutboxStatus;
  sendAt: number;
}

export interface HoldOptions<T> {
  key: string;
  label: string;
  delayMs: number;
  send: () => Promise<T>;
  onSend?: () => void;
  onSent?: (result: T) => void;
  onFailed?: (error: unknown) => void;
}

interface Held {
  entry: OutboxEntry;
  timer: ReturnType<typeof setTimeout> | null;
  run: () => void;
  sent: Promise<void> | null;
}

export class Outbox {
  readonly #items = new Map<string, Held>();
  readonly #listeners = new Set<() => void>();
  readonly #now: () => number;
  #snapshot: readonly OutboxEntry[] = [];

  constructor(options: { now?: () => number } = {}) {
    this.#now = options.now ?? Date.now;
  }

  hold<T>(options: HoldOptions<T>): boolean {
    if (this.#items.has(options.key)) return false;
    const entry: OutboxEntry = {
      key: options.key,
      label: options.label,
      status: "held",
      sendAt: this.#now() + Math.max(0, options.delayMs),
    };
    const held: Held = {
      entry,
      timer: null,
      sent: null,
      run: () => {
        held.timer = null;
        held.entry = { ...held.entry, status: "sending" };
        this.#emit();
        options.onSend?.();
        held.sent = options.send().then(
          (result) => {
            this.#items.delete(options.key);
            this.#emit();
            options.onSent?.(result);
          },
          (error: unknown) => {
            this.#items.delete(options.key);
            this.#emit();
            options.onFailed?.(error);
          },
        );
      },
    };
    this.#items.set(options.key, held);
    if (options.delayMs <= 0) held.run();
    else held.timer = setTimeout(held.run, options.delayMs);
    this.#emit();
    return true;
  }

  undo(key: string): boolean {
    const held = this.#items.get(key);
    if (!held || held.entry.status !== "held") return false;
    if (held.timer !== null) clearTimeout(held.timer);
    this.#items.delete(key);
    this.#emit();
    return true;
  }

  sendNow(key: string): boolean {
    const held = this.#items.get(key);
    if (!held || held.entry.status !== "held") return false;
    if (held.timer !== null) clearTimeout(held.timer);
    held.run();
    return true;
  }

  async sendAllNow(): Promise<void> {
    for (const key of [...this.#items.keys()]) this.sendNow(key);
    await Promise.allSettled([...this.#items.values()].flatMap((held) => (held.sent ? [held.sent] : [])));
  }

  has(key: string): boolean {
    return this.#items.has(key);
  }

  get busy(): boolean {
    return this.#items.size > 0;
  }

  dispose(): string[] {
    const dropped: string[] = [];
    for (const [key, held] of this.#items) {
      if (held.entry.status !== "held") continue;
      if (held.timer !== null) clearTimeout(held.timer);
      this.#items.delete(key);
      dropped.push(key);
    }
    this.#emit();
    return dropped;
  }

  getSnapshot = (): readonly OutboxEntry[] => this.#snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #emit(): void {
    this.#snapshot = [...this.#items.values()].map((h) => h.entry);
    for (const listener of [...this.#listeners]) listener();
  }
}
