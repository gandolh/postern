import type { Comparator, GetArgs, Id, QueryArgs, QueryChangesArgs, SetArgs, SetError } from "./core.js";

export interface SieveScript {
  id: Id;
  name: string | null;
  blobId: Id;
  isActive: boolean;
}

export type SieveScriptCreate = { name?: string | null; blobId: Id };
export type SieveScriptGetArgs = GetArgs<SieveScript>;

export interface SieveScriptSetArgs extends SetArgs<SieveScript, SieveScriptCreate> {
  onSuccessActivateScript?: Id | null;
  onSuccessDeactivateScript?: boolean;
}

export interface SieveScriptFilterCondition {
  name?: string;
  isActive?: boolean;
}

export type SieveScriptComparator = Comparator<"name" | "isActive">;
export type SieveScriptQueryArgs = QueryArgs<SieveScriptFilterCondition, SieveScriptComparator>;

export interface SieveScriptValidateArgs {
  accountId: Id;
  blobId: Id;
}

export interface SieveScriptValidateResponse {
  accountId: Id;
  /** `null` when valid. RFC 9661 says `invalidSieve`; Stalwart 0.16 sends `invalidScript`. */
  error: SetError | null;
}

export interface Quota {
  id: Id;
  resourceType: "count" | "octets" | (string & {});
  used: number;
  hardLimit: number;
  warnLimit?: number | null;
  softLimit?: number | null;
  scope: "account" | "domain" | "global" | (string & {});
  name: string;
  types: string[];
  description?: string | null;
}

export interface QuotaFilterCondition {
  name?: string;
  scope?: string;
  resourceType?: string;
  type?: string;
}

export type QuotaComparator = Comparator<"name" | "used">;
export type QuotaGetArgs = GetArgs<Quota>;
export type QuotaQueryArgs = QueryArgs<QuotaFilterCondition, QuotaComparator>;
export type QuotaQueryChangesArgs = QueryChangesArgs<QuotaFilterCondition, QuotaComparator>;

export type QuotaSetArgs = SetArgs<Quota, never>;
