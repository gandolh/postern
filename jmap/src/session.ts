import { Capability } from "./capabilities.js";
import { JmapNoAccountError, JmapProtocolError } from "./errors.js";
import type { Account, CoreCapability, Id, SessionObject } from "./types/core.js";
import { expandTemplate, normalizeBase, rebaseUrl } from "./url.js";

export const DEFAULT_LIMITS: CoreCapability = {
  maxSizeUpload: 50_000_000,
  maxConcurrentUpload: 4,
  maxSizeRequest: 10_000_000,
  maxConcurrentRequests: 4,
  maxCallsInRequest: 16,
  maxObjectsInGet: 500,
  maxObjectsInSet: 500,
  collationAlgorithms: [],
};

export interface DownloadParams {
  blobId: Id;
  name: string;
  type?: string;
  accountId?: Id;
}

export interface EventSourceParams {
  types: readonly string[] | "*";
  closeafter: "state" | "no";
  ping: number;
}

export class Session {
  readonly raw: SessionObject;
  readonly apiUrl: string;
  readonly downloadUrl: string;
  readonly uploadUrl: string;
  readonly eventSourceUrl: string;
  readonly username: string;
  readonly state: string;
  readonly capabilities: Readonly<Record<string, Record<string, unknown>>>;
  readonly accounts: Readonly<Record<Id, Account>>;
  readonly primaryAccounts: Readonly<Record<string, Id>>;
  readonly accountId: Id;
  readonly limits: Readonly<CoreCapability>;

  constructor(raw: SessionObject, base: string) {
    for (const key of ["apiUrl", "downloadUrl", "uploadUrl", "eventSourceUrl"] as const) {
      if (typeof raw[key] !== "string") throw new JmapProtocolError(`Session has no ${key}`);
    }
    const accountId = raw.primaryAccounts?.[Capability.Mail];
    if (!accountId) throw new JmapNoAccountError("The session has no mail account; not signed in?");
    const b = normalizeBase(base);
    this.raw = raw;
    this.apiUrl = rebaseUrl(raw.apiUrl, b);
    this.downloadUrl = rebaseUrl(raw.downloadUrl, b);
    this.uploadUrl = rebaseUrl(raw.uploadUrl, b);
    this.eventSourceUrl = rebaseUrl(raw.eventSourceUrl, b);
    this.username = raw.username;
    this.state = raw.state;
    this.capabilities = raw.capabilities ?? {};
    this.accounts = raw.accounts ?? {};
    this.primaryAccounts = raw.primaryAccounts;
    this.accountId = accountId;
    const core = (raw.capabilities?.[Capability.Core] ?? {}) as Partial<CoreCapability>;
    this.limits = { ...DEFAULT_LIMITS, ...core };
  }

  hasCapability(urn: string): boolean {
    return urn in this.capabilities;
  }

  accountIdFor(urn: string | undefined): Id {
    return (urn && this.primaryAccounts[urn]) || this.accountId;
  }

  accountCapability<T = Record<string, unknown>>(urn: string, accountId: Id = this.accountId): T | undefined {
    return this.accounts[accountId]?.accountCapabilities[urn] as T | undefined;
  }

  uploadUrlFor(accountId: Id = this.accountId): string {
    return expandTemplate(this.uploadUrl, { accountId });
  }

  downloadUrlFor(params: DownloadParams): string {
    return expandTemplate(this.downloadUrl, {
      accountId: params.accountId ?? this.accountId,
      blobId: params.blobId,
      name: params.name,
      type: params.type ?? "application/octet-stream",
    });
  }

  eventSourceUrlFor(params: EventSourceParams): string {
    return expandTemplate(this.eventSourceUrl, {
      types: params.types === "*" ? "*" : params.types.join(","),
      closeafter: params.closeafter,
      ping: String(params.ping),
    });
  }
}
