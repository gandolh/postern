import { JmapError, JmapNetworkError } from "../errors.js";
import type { AuthProvider, FetchLike } from "../http.js";
import { backoffDelay } from "../push/backoff.js";
import { normalizeBase } from "../url.js";
import { SessionExpiredError, SignInError, SignedOutError, TokenEndpointError } from "./errors.js";
import { IdleTimeout } from "./idle.js";
import { createPkce } from "./pkce.js";
import {
  DEFAULT_SCOPE,
  POSTERN_CLIENT_ID,
  exchangeCode,
  fetchUserInfo,
  refreshGrant,
  requestAuthCode,
  type TokenGrant,
  type UserInfo,
} from "./protocol.js";
import type { SessionStore, StoredSession } from "./store.js";

export const REFRESH_LEAD_MS = 5 * 60 * 1000;

const EXPIRY_SKEW_MS = 30 * 1000;

const RECENT_REFRESH_MS = 5 * 1000;

const MAX_DELAY_MS = 2_147_483_647;

export const ACTIVITY_SAVE_MS = 60 * 1000;

const REFRESH_RETRY = { initialMs: 5_000, maxMs: 5 * 60_000 };

export const BEFORE_SIGN_OUT_MS = 3000;

export type AuthStatus = "signedOut" | "active" | "expired";

export type SignOutReason = "user" | "idle";

export type BeforeSignOutHook = (reason: SignOutReason) => unknown;

export interface AuthStatusEvent {
  status: AuthStatus;
  reason?: SignOutReason;
}

export interface AuthAccount {
  id: string;
  username: string;
  name: string | undefined;
}

export type SignInOutcome = "signedIn" | "mfaRequired";

export type ResumeOutcome = "resumed" | "none" | "idle" | "refused" | "unreachable" | "cancelled";

export interface AuthSessionOptions {
  baseUrl: string;
  redirectUri: string;
  clientId?: string;
  scope?: string;
  fetch?: FetchLike;
  idleTimeoutMs?: number;
  refreshLeadMs?: number;
  beforeSignOutMs?: number;
  store?: SessionStore;
  now?: () => number;
}

export interface SignInOptions {
  mfaToken?: string;
  signal?: AbortSignal;
}

export class AuthSession implements AuthProvider {
  readonly baseUrl: string;
  readonly redirectUri: string;
  readonly clientId: string;
  readonly scope: string;
  readonly #fetch: FetchLike;
  readonly #now: () => number;
  readonly #lead: number;
  readonly #idle: IdleTimeout;
  readonly #listeners = new Set<(event: AuthStatusEvent) => void>();
  readonly #beforeSignOut = new Set<BeforeSignOutHook>();
  readonly #beforeSignOutMs: number;
  readonly #store: SessionStore | undefined;

  #status: AuthStatus = "signedOut";
  #account: AuthAccount | undefined;
  #access: string | undefined;
  #refresh: string | undefined;
  #expiresAt = 0;
  #refreshAt = 0;
  #lastRefreshAt = 0;
  #generation = 0;
  #refreshing: { generation: number; promise: Promise<boolean> } | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #retryAttempt = 0;
  #signingIn = false;
  #ending: Promise<void> | undefined;
  #resuming: { generation: number; promise: Promise<ResumeOutcome> } | undefined;
  #savedActivity = 0;

  constructor(options: AuthSessionOptions) {
    this.baseUrl = normalizeBase(options.baseUrl);
    this.redirectUri = options.redirectUri;
    this.clientId = options.clientId ?? POSTERN_CLIENT_ID;
    this.scope = options.scope ?? DEFAULT_SCOPE;
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#now = options.now ?? Date.now;
    this.#lead = options.refreshLeadMs ?? REFRESH_LEAD_MS;
    this.#beforeSignOutMs = options.beforeSignOutMs ?? BEFORE_SIGN_OUT_MS;
    this.#store = options.store;
    this.#idle = new IdleTimeout({
      timeoutMs: options.idleTimeoutMs,
      now: this.#now,
      onIdle: () => void this.#signOut("idle"),
    });
  }

  get status(): AuthStatus {
    return this.#status;
  }

  get account(): AuthAccount | undefined {
    return this.#account;
  }

  onStatus(listener: (event: AuthStatusEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  onBeforeSignOut(hook: BeforeSignOutHook): () => void {
    this.#beforeSignOut.add(hook);
    return () => {
      this.#beforeSignOut.delete(hook);
    };
  }

  async signIn(username: string, password: string, options: SignInOptions = {}): Promise<SignInOutcome> {
    if (this.#status === "active") throw new JmapError("Already signed in; sign out first");
    if (this.#signingIn) throw new JmapError("A sign-in is already running");
    if (this.checkIdle()) throw new SignedOutError();
    this.#signingIn = true;
    try {
      const kept = this.#load();
      if (kept && kept.username.trim().toLowerCase() !== username.trim().toLowerCase()) this.#forget();
      const again = this.#status === "expired" ? this.#account : undefined;
      const generation = this.#generation;
      const pkce = await createPkce();
      const answer = await requestAuthCode(
        this.#fetch,
        this.baseUrl,
        {
          accountName: username.trim(),
          accountSecret: password,
          mfaToken: options.mfaToken?.trim(),
          clientId: this.clientId,
          redirectUri: this.redirectUri,
          scope: this.scope,
          codeChallenge: pkce.challenge,
        },
        options.signal,
      );
      if (generation !== this.#generation) throw new SignedOutError();
      if (answer.type === "mfaRequired") return "mfaRequired";

      let grant: TokenGrant;
      try {
        grant = await exchangeCode(
          this.#fetch,
          this.baseUrl,
          { code: answer.code, clientId: this.clientId, redirectUri: this.redirectUri, codeVerifier: pkce.verifier },
          options.signal,
        );
      } catch (err) {
        if (err instanceof TokenEndpointError) {
          throw new SignInError("server", "The mail server refused the authorization code", {
            status: err.status,
            cause: err,
          });
        }
        throw err;
      }
      if (generation !== this.#generation) throw new SignedOutError();
      const info = await fetchUserInfo(this.#fetch, this.baseUrl, grant.accessToken, options.signal);

      if (generation !== this.#generation) throw new SignedOutError();
      if (again && again.id !== info.sub) throw new SignInError("rejected", "That is a different account");

      this.#generation++;
      this.#account = { id: info.sub, username: info.email, name: info.name };
      this.#refresh = undefined;
      this.#retryAttempt = 0;
      this.#apply(grant);
      this.#status = "active";
      this.#idle.start();
      this.#persist();
      this.#emit({ status: "active" });
      return "signedIn";
    } finally {
      this.#signingIn = false;
    }
  }

  resumable(): boolean {
    return this.#status === "signedOut" && this.#load() !== undefined;
  }

  resume(): Promise<ResumeOutcome> {
    if (this.#status !== "signedOut" || this.#signingIn) return Promise.resolve("none");
    const generation = this.#generation;
    if (this.#resuming?.generation === generation) return this.#resuming.promise;
    const promise = this.#runResume(generation).finally(() => {
      if (this.#resuming?.promise === promise) this.#resuming = undefined;
    });
    this.#resuming = { generation, promise };
    return promise;
  }

  async #runResume(generation: number): Promise<ResumeOutcome> {
    const kept = this.#load();
    if (!kept) return "none";
    const now = this.#now();
    const last = Math.min(kept.lastActivity, now);
    if (Number.isFinite(this.#idle.timeoutMs) && now - last >= this.#idle.timeoutMs) {
      this.#forget();
      return "idle";
    }
    const overtaken = () => generation !== this.#generation || this.#status !== "signedOut";
    let grant: TokenGrant;
    try {
      grant = await refreshGrant(this.#fetch, this.baseUrl, {
        refreshToken: kept.refreshToken,
        clientId: this.clientId,
      });
    } catch (err) {
      if (overtaken()) return "cancelled";
      if (err instanceof TokenEndpointError) {
        this.#forget();
        return "refused";
      }
      return "unreachable";
    }
    if (overtaken()) return "cancelled";
    const refreshToken = grant.refreshToken ?? kept.refreshToken;
    if (grant.refreshToken) this.#save({ ...kept, refreshToken });
    let info: UserInfo;
    try {
      info = await fetchUserInfo(this.#fetch, this.baseUrl, grant.accessToken);
    } catch {
      return overtaken() ? "cancelled" : "unreachable";
    }
    if (overtaken()) return "cancelled";
    this.#generation++;
    this.#account = { id: info.sub, username: info.email, name: info.name };
    this.#refresh = refreshToken;
    this.#retryAttempt = 0;
    this.#apply(grant);
    this.#status = "active";
    this.#idle.start(last);
    this.#persist();
    this.#emit({ status: "active" });
    return "resumed";
  }

  async authorization(): Promise<string> {
    this.#checkIdle();
    this.#assertActive();
    const now = this.#now();
    if (now >= this.#expiresAt - EXPIRY_SKEW_MS) {
      await this.refresh();
      this.#assertActive();
      if (this.#now() >= this.#expiresAt) {
        throw new JmapNetworkError("Could not renew the session: the mail server did not answer");
      }
    } else if (now >= this.#refreshAt) {
      void this.refresh();
    }
    return `Bearer ${this.#access ?? ""}`;
  }

  async onUnauthorized(): Promise<boolean> {
    if (this.#status !== "active") return false;
    if (this.#refreshing?.generation === this.#generation) return this.#refreshing.promise;
    if (this.#now() - this.#lastRefreshAt < RECENT_REFRESH_MS) return true;
    return this.refresh();
  }

  refresh(): Promise<boolean> {
    if (this.#status !== "active") return Promise.resolve(false);
    const generation = this.#generation;
    if (this.#refreshing?.generation === generation) return this.#refreshing.promise;
    const token = this.#refresh;
    if (!token) {
      if (this.#now() >= this.#expiresAt) this.#expire();
      return Promise.resolve(false);
    }
    const promise = this.#runRefresh(token, generation).finally(() => {
      if (this.#refreshing?.promise === promise) this.#refreshing = undefined;
    });
    this.#refreshing = { generation, promise };
    return promise;
  }

  noteActivity(): void {
    this.#idle.activity();
    if (this.#status === "active" && this.#idle.lastActivity - this.#savedActivity >= ACTIVITY_SAVE_MS) this.#persist();
  }

  checkIdle(): boolean {
    return this.#idle.check();
  }

  async signOut(reason: SignOutReason = "user"): Promise<void> {
    return this.#signOut(reason);
  }

  #signOut(reason: SignOutReason): Promise<void> {
    if (this.#ending) return this.#ending;
    if (this.#status !== "active" || this.#beforeSignOut.size === 0) {
      this.#end(reason);
      return Promise.resolve();
    }
    this.#idle.stop();
    const hooks = [...this.#beforeSignOut];
    const ending = settleWithin(
      hooks.map((hook) => Promise.resolve().then(() => hook(reason))),
      this.#beforeSignOutMs,
    ).finally(() => {
      this.#ending = undefined;
      this.#end(reason);
    });
    this.#ending = ending;
    return ending;
  }

  async #runRefresh(token: string, generation: number): Promise<boolean> {
    try {
      const grant = await refreshGrant(this.#fetch, this.baseUrl, { refreshToken: token, clientId: this.clientId });
      if (generation !== this.#generation || this.#status !== "active") return false;
      this.#retryAttempt = 0;
      this.#apply(grant);
      if (grant.refreshToken) this.#persist();
      return true;
    } catch (err) {
      if (generation !== this.#generation || this.#status !== "active") return false;
      if (err instanceof TokenEndpointError) {
        this.#expire();
      } else {
        this.#schedule(backoffDelay(this.#retryAttempt++, REFRESH_RETRY), () => void this.refresh());
      }
      return false;
    }
  }

  #apply(grant: TokenGrant): void {
    const now = this.#now();
    const lifetime = Math.max(0, grant.expiresIn) * 1000;
    this.#access = grant.accessToken;
    if (grant.refreshToken) this.#refresh = grant.refreshToken;
    this.#expiresAt = now + lifetime;
    this.#refreshAt = now + lifetime - Math.min(this.#lead, lifetime / 4);
    this.#lastRefreshAt = now;
    if (this.#refresh) this.#schedule(this.#refreshAt - now, () => void this.refresh());
    else this.#schedule(this.#expiresAt - now, () => void this.refresh());
  }

  #schedule(delay: number, run: () => void): void {
    this.#clearTimer();
    this.#timer = setTimeout(
      () => {
        this.#timer = undefined;
        run();
      },
      Math.min(MAX_DELAY_MS, Math.max(0, delay)),
    );
  }

  #clearTimer(): void {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #dropTokens(): void {
    this.#generation++;
    this.#access = undefined;
    this.#refresh = undefined;
    this.#expiresAt = 0;
    this.#refreshAt = 0;
    this.#lastRefreshAt = 0;
    this.#retryAttempt = 0;
    this.#refreshing = undefined;
    this.#clearTimer();
  }

  #expire(): void {
    if (this.#status !== "active") return;
    this.#dropTokens();
    this.#forget();
    this.#status = "expired";
    this.#emit({ status: "expired" });
  }

  #end(reason: SignOutReason): void {
    this.#idle.stop();
    this.#dropTokens();
    if (this.#status === "signedOut") return;
    this.#forget();
    this.#account = undefined;
    this.#status = "signedOut";
    this.#emit({ status: "signedOut", reason });
  }

  #checkIdle(): void {
    this.#idle.check();
  }

  #load(): StoredSession | undefined {
    try {
      const kept = this.#store?.load();
      return kept && typeof kept.refreshToken === "string" && kept.refreshToken && typeof kept.username === "string"
        ? kept
        : undefined;
    } catch {
      return undefined;
    }
  }

  #save(session: StoredSession): void {
    try {
      this.#store?.save(session);
    } catch {
      // Nothing to do: the next reload signs in with the password.
    }
  }

  #forget(): void {
    try {
      this.#store?.clear();
    } catch {
      // As above.
    }
  }

  #persist(): void {
    if (!this.#store || this.#status !== "active" || !this.#refresh || !this.#account) return;
    const lastActivity = this.#idle.lastActivity;
    this.#savedActivity = lastActivity;
    const { username, name } = this.#account;
    this.#save({ refreshToken: this.#refresh, username, ...(name ? { name } : {}), lastActivity });
  }

  #assertActive(): void {
    if (this.#status === "expired") throw new SessionExpiredError();
    if (this.#status !== "active" || !this.#access) throw new SignedOutError();
  }

  #emit(event: AuthStatusEvent): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener(event);
      } catch (err) {
        queueMicrotask(() => {
          throw err;
        });
      }
    }
  }
}

async function settleWithin(promises: readonly Promise<unknown>[], ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, Math.min(MAX_DELAY_MS, Math.max(0, ms)));
  });
  try {
    await Promise.race([Promise.allSettled(promises), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
