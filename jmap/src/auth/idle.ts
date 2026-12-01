export const IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000;

const MAX_DELAY_MS = 2_147_483_647;

export interface IdleTimeoutOptions {
  timeoutMs?: number;
  onIdle: () => void;
  now?: () => number;
}

export class IdleTimeout {
  readonly timeoutMs: number;
  readonly #onIdle: () => void;
  readonly #now: () => number;
  #last = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running = false;

  constructor(options: IdleTimeoutOptions) {
    this.timeoutMs = options.timeoutMs ?? IDLE_TIMEOUT_MS;
    this.#onIdle = options.onIdle;
    this.#now = options.now ?? Date.now;
  }

  get running(): boolean {
    return this.#running;
  }

  start(from?: number): void {
    this.#running = true;
    const now = this.#now();
    this.#last = from === undefined ? now : Math.min(from, now);
    this.#schedule(this.timeoutMs - (now - this.#last));
  }

  get lastActivity(): number {
    return this.#last;
  }

  stop(): void {
    this.#running = false;
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  activity(): void {
    if (!this.#running) return;
    if (this.check()) return;
    this.#last = this.#now();
  }

  check(): boolean {
    if (!this.expired()) return false;
    this.stop();
    this.#onIdle();
    return true;
  }

  expired(): boolean {
    return this.#running && Number.isFinite(this.timeoutMs) && this.#now() - this.#last >= this.timeoutMs;
  }

  #schedule(delay: number): void {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
    if (!Number.isFinite(this.timeoutMs)) return;
    this.#timer = setTimeout(() => this.#check(), Math.min(MAX_DELAY_MS, Math.max(0, delay)));
  }

  #check(): void {
    this.#timer = undefined;
    if (!this.#running) return;
    const remaining = this.timeoutMs - (this.#now() - this.#last);
    if (remaining > 0) {
      this.#schedule(remaining);
      return;
    }
    this.stop();
    this.#onIdle();
  }
}
