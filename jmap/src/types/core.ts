export type Id = string;

export type UTCDate = string;

export type DateTime = string;

export type PatchObject = Record<string, unknown>;

export type Invocation = [name: string, args: Record<string, unknown>, callId: string];

export interface ResultReferenceObject {
  resultOf: string;
  name: string;
  path: string;
}

export interface JmapRequestBody {
  using: string[];
  methodCalls: Invocation[];
  createdIds?: Record<Id, Id>;
}

export interface JmapResponseBody {
  methodResponses: Invocation[];
  createdIds?: Record<Id, Id>;
  sessionState: string;
}

export interface CoreCapability {
  maxSizeUpload: number;
  maxConcurrentUpload: number;
  maxSizeRequest: number;
  maxConcurrentRequests: number;
  maxCallsInRequest: number;
  maxObjectsInGet: number;
  maxObjectsInSet: number;
  collationAlgorithms: string[];
}

export interface Account {
  name: string;
  isPersonal: boolean;
  isReadOnly: boolean;
  accountCapabilities: Record<string, Record<string, unknown>>;
}

export interface SessionObject {
  capabilities: Record<string, Record<string, unknown>>;
  accounts: Record<Id, Account>;
  primaryAccounts: Record<string, Id>;
  username: string;
  apiUrl: string;
  downloadUrl: string;
  uploadUrl: string;
  eventSourceUrl: string;
  state: string;
}

export interface ProblemDetails {
  type: string;
  status?: number;
  title?: string;
  detail?: string;
  limit?: string;
  [key: string]: unknown;
}

export interface SetError {
  type: SetErrorType;
  description?: string | null;
  properties?: string[];
  existingId?: Id;
  [key: string]: unknown;
}

export type SetErrorType =
  | "forbidden"
  | "overQuota"
  | "tooLarge"
  | "rateLimit"
  | "notFound"
  | "invalidPatch"
  | "willDestroy"
  | "invalidProperties"
  | "singleton"
  | "alreadyExists"
  | "mailboxHasChild"
  | "mailboxHasEmail"
  | "blobNotFound"
  | "tooManyKeywords"
  | "tooManyMailboxes"
  | "invalidEmail"
  | "tooManyRecipients"
  | "noRecipients"
  | "invalidRecipients"
  | "forbiddenMailFrom"
  | "forbiddenFrom"
  | "forbiddenToSend"
  | "cannotUnsend"
  | "invalidSieve"
  | "sieveIsActive"
  | "addressBookHasContents"
  | (string & {});

export interface GetArgs<T> {
  accountId: Id;
  ids?: Id[] | null;
  properties?: (keyof T & string)[] | null;
}

export interface GetResponse<T> {
  accountId: Id;
  state: string;
  list: T[];
  notFound: Id[] | null;
}

export interface ChangesArgs {
  accountId: Id;
  sinceState: string;
  maxChanges?: number | null;
}

export interface ChangesResponse {
  accountId: Id;
  oldState: string;
  newState: string;
  hasMoreChanges: boolean;
  created: Id[];
  updated: Id[];
  destroyed: Id[];
}

export interface ChangesWithPropertiesResponse extends ChangesResponse {
  updatedProperties?: string[] | null;
}

export interface SetArgs<T, C = Partial<T>> {
  accountId: Id;
  ifInState?: string | null;
  create?: Record<Id, C> | null;
  update?: Record<Id, PatchObject> | null;
  destroy?: Id[] | null;
}

export interface SetResponse<T> {
  accountId: Id;
  oldState: string | null;
  newState: string;
  created: Record<Id, Partial<T> & { id: Id }> | null;
  updated: Record<Id, Partial<T> | null> | null;
  destroyed: Id[] | null;
  notCreated: Record<Id, SetError> | null;
  notUpdated: Record<Id, SetError> | null;
  notDestroyed: Record<Id, SetError> | null;
}

export interface Comparator<P extends string = string> {
  property: P;
  isAscending?: boolean;
  collation?: string;
}

export type Filter<C> = C | FilterOperator<C>;

export interface FilterOperator<C> {
  operator: "AND" | "OR" | "NOT";
  conditions: Filter<C>[];
}

export interface QueryArgs<C, S extends Comparator = Comparator> {
  accountId: Id;
  filter?: Filter<C> | null;
  sort?: S[] | null;
  position?: number;
  anchor?: Id | null;
  anchorOffset?: number;
  limit?: number | null;
  calculateTotal?: boolean;
}

export interface QueryResponse {
  accountId: Id;
  queryState: string;
  canCalculateChanges: boolean;
  position: number;
  ids: Id[];
  total?: number;
  limit?: number;
}

export interface QueryChangesArgs<C, S extends Comparator = Comparator> {
  accountId: Id;
  filter?: Filter<C> | null;
  sort?: S[] | null;
  sinceQueryState: string;
  maxChanges?: number | null;
  upToId?: Id | null;
  calculateTotal?: boolean;
}

export interface AddedItem {
  id: Id;
  index: number;
}

export interface QueryChangesResponse {
  accountId: Id;
  oldQueryState: string;
  newQueryState: string;
  total?: number;
  removed: Id[];
  added: AddedItem[];
}

export interface UploadResponse {
  accountId: Id;
  blobId: Id;
  type: string;
  size: number;
}
