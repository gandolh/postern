import type { CallArgs } from "../request.js";
import type {
  ChangesWithPropertiesResponse,
  GetResponse,
  Id,
  QueryChangesResponse,
  QueryResponse,
  SetError,
  SetResponse,
  UploadResponse,
} from "../types/core.js";
import type { Quota, SieveScript } from "../types/sieve.js";
import type { CallOptions, ChangesOptions, MethodCaller } from "./caller.js";

export type Uploader = (body: string, options: { type: string; signal?: AbortSignal }) => Promise<UploadResponse>;

export class SieveScriptMethods {
  readonly #c: MethodCaller;
  readonly #upload: Uploader;
  constructor(caller: MethodCaller, upload: Uploader) {
    this.#c = caller;
    this.#upload = upload;
  }

  get(args: CallArgs<"SieveScript/get"> = {}, options?: CallOptions): Promise<GetResponse<SieveScript>> {
    return this.#c.call("SieveScript/get", args, options);
  }

  query(args: CallArgs<"SieveScript/query"> = {}, options?: CallOptions): Promise<QueryResponse> {
    return this.#c.call("SieveScript/query", args, options);
  }

  set(args: CallArgs<"SieveScript/set">, options?: CallOptions): Promise<SetResponse<SieveScript>> {
    return this.#c.call("SieveScript/set", args, options);
  }

  /**
   * `SieveScript/validate`: null if the uploaded script is valid, else the
   * error (Stalwart's type is `invalidScript`; RFC 9661 says `invalidSieve`).
   */
  async validate(blobId: Id, options?: CallOptions): Promise<SetError | null> {
    return (await this.#c.call("SieveScript/validate", { blobId }, options)).error;
  }

  async validateSource(source: string, options: CallOptions = {}): Promise<SetError | null> {
    const { blobId } = await this.#upload(source, { type: "application/sieve", signal: options.signal });
    return this.validate(blobId, options);
  }
}

export class QuotaMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"Quota/get"> = {}, options?: CallOptions): Promise<GetResponse<Quota>> {
    return this.#c.call("Quota/get", args, options);
  }

  changes(sinceState: string, options: ChangesOptions = {}): Promise<ChangesWithPropertiesResponse> {
    return this.#c.call("Quota/changes", { sinceState, maxChanges: options.maxChanges }, options);
  }

  query(args: CallArgs<"Quota/query"> = {}, options?: CallOptions): Promise<QueryResponse> {
    return this.#c.call("Quota/query", args, options);
  }

  queryChanges(args: CallArgs<"Quota/queryChanges">, options?: CallOptions): Promise<QueryChangesResponse> {
    return this.#c.call("Quota/queryChanges", args, options);
  }
}
