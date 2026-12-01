import {
  JmapSetError,
  type EmailPushConfig,
  type Id,
  type PushSubscription,
  type PushSubscriptionCreate,
} from "@postern/jmap";
import { TimeoutError, withDeadline, withTimeout } from "./deadline";
import { base64UrlToBytes, deviceClientId, sameKey } from "./device";
import { readChoice, writeChoice } from "./settings";
import { VerificationTimeoutError, type VerificationInbox } from "./verification";

export const EXPIRES_MS = 7 * 24 * 3600 * 1000;
export const VERIFY_TIMEOUT_MS = 90_000;
export const PUSH_TYPES: readonly string[] = ["EmailDelivery"];
export const EMAIL_PUSH_PROPERTIES: readonly string[] = ["id", "threadId", "from", "subject"];
export const SUBSCRIBE_TIMEOUT_MS = 20_000;
const FORGET_SERVER_MS = 1500;

export interface BrowserSubscription {
  endpoint: string;
  options?: { applicationServerKey: ArrayBuffer | null } | undefined;
  toJSON(): { keys?: Record<string, string> | undefined };
  unsubscribe(): Promise<boolean>;
}

export interface PushManagerLike {
  getSubscription(): Promise<BrowserSubscription | null>;
  subscribe(options: {
    userVisibleOnly: boolean;
    applicationServerKey: Uint8Array<ArrayBuffer>;
  }): Promise<BrowserSubscription>;
}

export interface BrowserPush {
  pushManager(): Promise<PushManagerLike | null>;
  permission(): NotificationPermission | "unsupported";
  requestPermission(): Promise<NotificationPermission>;
}

export interface PushServer {
  get(
    args: { properties: (keyof PushSubscription)[] },
    options?: { signal?: AbortSignal },
  ): Promise<{ list: Partial<PushSubscription>[] }>;
  set(args: { destroy: Id[] }, options?: { signal?: AbortSignal }): Promise<unknown>;
  create(subscription: PushSubscriptionCreate, options?: { signal?: AbortSignal }): Promise<{ id: Id }>;
  verify(id: Id, code: string, options?: { signal?: AbortSignal }): Promise<void>;
  update(id: Id, patch: { expires: string }, options?: { signal?: AbortSignal }): Promise<void>;
}

export interface WebPushDeps {
  username: string;
  vapidKey: string | null;
  server: PushServer;
  browser: BrowserPush;
  inbox: VerificationInbox;
  emailPush: () => Promise<Record<Id, EmailPushConfig> | null>;
  now?: () => number;
  verifyTimeoutMs?: number;
  subscribeTimeoutMs?: number;
}

export type WebPushProblem = "denied" | "unavailable" | "pushService" | "timeout" | "failed";

export interface WebPushSnapshot {
  on: boolean;
  busy: boolean;
  problem: WebPushProblem | null;
}

function problemOf(err: unknown): WebPushProblem {
  if (err instanceof VerificationTimeoutError) return "timeout";
  if (err instanceof TimeoutError) return "pushService";
  return "failed";
}

function isoSeconds(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function sameTypes(a: readonly string[] | null | undefined, b: readonly string[]): boolean {
  return JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...b].sort());
}

export class WebPush {
  readonly #d: WebPushDeps;
  readonly #listeners = new Set<() => void>();
  #snapshot: WebPushSnapshot;
  #abort = new AbortController();

  constructor(deps: WebPushDeps) {
    this.#d = deps;
    this.#snapshot = { on: readChoice(deps.username).on, busy: false, problem: null };
  }

  get supported(): boolean {
    return this.#d.vapidKey !== null && this.#d.browser.permission() !== "unsupported";
  }

  getSnapshot = (): WebPushSnapshot => this.#snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #set(patch: Partial<WebPushSnapshot>): void {
    this.#snapshot = { ...this.#snapshot, ...patch };
    for (const l of [...this.#listeners]) l();
  }

  async enable(): Promise<void> {
    if (this.#snapshot.busy) return;
    this.#renew();
    this.#set({ busy: true, problem: null });
    let problem: WebPushProblem | null = null;
    try {
      // Asked first, inside the click: Safari only shows the prompt for a user gesture.
      const permission =
        this.#d.browser.permission() === "granted" ? "granted" : await this.#d.browser.requestPermission();
      const manager = permission === "granted" && this.supported ? await this.#d.browser.pushManager() : null;
      if (permission !== "granted") problem = "denied";
      else if (!manager) problem = "unavailable";
      else {
        await this.#register(manager, this.#abort.signal);
        writeChoice(this.#d.username, { on: true });
      }
    } catch (err) {
      problem = problemOf(err);
    }
    this.#set({ busy: false, problem, on: readChoice(this.#d.username).on });
  }

  #renew(): void {
    if (this.#abort.signal.aborted) this.#abort = new AbortController();
  }

  async disable(): Promise<void> {
    if (this.#snapshot.busy) return;
    this.#set({ busy: true, problem: null });
    try {
      await this.#forget(this.#abort.signal);
    } catch {
      // Off is off: the subscription expires within 7 days even if the server missed the destroy.
    }
    writeChoice(this.#d.username, { on: false, verified: null });
    this.#set({ on: false, busy: false });
  }

  async refresh(): Promise<void> {
    const choice = readChoice(this.#d.username);
    if (!choice.on || !this.supported || this.#d.browser.permission() !== "granted") return;
    this.#renew();
    this.#set({ busy: true, problem: null });
    try {
      const manager = await this.#d.browser.pushManager();
      if (manager) await this.#register(manager, this.#abort.signal);
    } catch (err) {
      if (!this.#abort.signal.aborted) this.#set({ problem: problemOf(err) });
    } finally {
      this.#set({ busy: false });
    }
  }

  async forget(): Promise<void> {
    if (!readChoice(this.#d.username).on) return;
    this.#abort.abort();
    const manager = await this.#d.browser.pushManager().catch(() => null);
    const sub = await manager?.getSubscription().catch(() => null);
    if (!sub) return;
    await withDeadline(this.#destroyMine(sub), FORGET_SERVER_MS);
    await sub.unsubscribe().catch(() => false);
    writeChoice(this.#d.username, { verified: null });
  }

  async dropBrowserSubscription(): Promise<void> {
    this.#abort.abort();
    if (!readChoice(this.#d.username).on) return;
    const manager = await this.#d.browser.pushManager().catch(() => null);
    const sub = await manager?.getSubscription().catch(() => null);
    if (!sub) return;
    await sub.unsubscribe().catch(() => false);
  }

  async #forget(signal: AbortSignal): Promise<void> {
    const manager = await this.#d.browser.pushManager();
    const sub = await manager?.getSubscription();
    if (!sub) return;
    try {
      await this.#destroyMine(sub, signal);
    } finally {
      await sub.unsubscribe().catch(() => false);
    }
  }

  async #destroyMine(sub: BrowserSubscription, signal?: AbortSignal): Promise<void> {
    const mine = await deviceClientId(this.#d.username, sub.endpoint);
    const previous = readChoice(this.#d.username).verified;
    const { list } = await this.#d.server.get({ properties: ["id", "deviceClientId"] }, { signal });
    const ids = list
      .filter((s) => s.id && (s.deviceClientId === mine || (previous !== null && s.deviceClientId === previous)))
      .map((s) => s.id as Id);
    if (ids.length) await this.#d.server.set({ destroy: ids }, { signal });
  }

  async #register(manager: PushManagerLike, signal: AbortSignal): Promise<void> {
    const { username, server, inbox, vapidKey } = this.#d;
    if (vapidKey === null) throw new Error("No VAPID key");
    const key = base64UrlToBytes(vapidKey);
    let sub = await manager.getSubscription();
    if (sub && !sameKey(sub.options?.applicationServerKey, key)) {
      await sub.unsubscribe().catch(() => false);
      sub = null;
    }
    sub ??= await withTimeout(
      manager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
      this.#d.subscribeTimeoutMs ?? SUBSCRIBE_TIMEOUT_MS,
      "Subscribing to the browser's push service",
    );
    const keys = sub.toJSON().keys;
    if (!keys?.["p256dh"] || !keys["auth"]) throw new Error("The browser gave a subscription without encryption keys");

    const id = await deviceClientId(username, sub.endpoint);
    const emailPush = await this.#d.emailPush();
    const expires = isoSeconds((this.#d.now ?? Date.now)() + EXPIRES_MS);
    const choice = readChoice(username);
    const { list } = await server.get({ properties: ["id", "deviceClientId", "types", "emailPush"] }, { signal });
    const mine = list.filter((s) => s.id && s.deviceClientId === id);
    const stale =
      choice.verified !== null && choice.verified !== id
        ? list.filter((s) => s.id && s.deviceClientId === choice.verified)
        : [];

    const current = mine.length === 1 ? mine[0] : undefined;
    if (
      current?.id &&
      choice.verified === id &&
      sameTypes(current.types, PUSH_TYPES) &&
      Boolean(current.emailPush) === Boolean(emailPush)
    ) {
      await server.update(current.id, { expires }, { signal });
      if (stale.length) await server.set({ destroy: stale.map((s) => s.id as Id) }, { signal });
      return;
    }

    const drop = [...mine, ...stale].map((s) => s.id as Id);
    if (drop.length) await server.set({ destroy: drop }, { signal });
    writeChoice(username, { verified: null });
    const created = await server.create(
      {
        deviceClientId: id,
        url: sub.endpoint,
        keys: { p256dh: keys["p256dh"], auth: keys["auth"] },
        types: [...PUSH_TYPES],
        expires,
        ...(emailPush ? { emailPush } : {}),
      },
      { signal },
    );
    try {
      const timeout = this.#d.verifyTimeoutMs ?? VERIFY_TIMEOUT_MS;
      const deadline = Date.now() + timeout;
      const code = await inbox.waitFor(created.id, timeout, signal);
      try {
        await server.verify(created.id, code, { signal });
      } catch (err) {
        if (!(err instanceof JmapSetError)) throw err;
        const next = await inbox.waitFor(created.id, Math.max(0, deadline - Date.now()), signal);
        await server.verify(created.id, next, { signal });
      }
    } catch (err) {
      await server.set({ destroy: [created.id] }).catch(() => undefined);
      throw err;
    }
    writeChoice(username, { verified: id });
  }
}
