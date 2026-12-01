import { JmapProtocolError, JmapSetError } from "../errors.js";
import type { CallArgs } from "../request.js";
import type { ChangesResponse, GetResponse, QueryChangesResponse, QueryResponse, SetResponse } from "../types/core.js";
import type { EmailSubmission, Identity, VacationResponse } from "../types/submission.js";
import type { CallOptions, ChangesOptions, MethodCaller } from "./caller.js";

export class IdentityMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"Identity/get"> = {}, options?: CallOptions): Promise<GetResponse<Identity>> {
    return this.#c.call("Identity/get", args, options);
  }

  changes(sinceState: string, options: ChangesOptions = {}): Promise<ChangesResponse> {
    return this.#c.call("Identity/changes", { sinceState, maxChanges: options.maxChanges }, options);
  }

  set(args: CallArgs<"Identity/set">, options?: CallOptions): Promise<SetResponse<Identity>> {
    return this.#c.call("Identity/set", args, options);
  }
}

export class EmailSubmissionMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"EmailSubmission/get"> = {}, options?: CallOptions): Promise<GetResponse<EmailSubmission>> {
    return this.#c.call("EmailSubmission/get", args, options);
  }

  changes(sinceState: string, options: ChangesOptions = {}): Promise<ChangesResponse> {
    return this.#c.call("EmailSubmission/changes", { sinceState, maxChanges: options.maxChanges }, options);
  }

  query(args: CallArgs<"EmailSubmission/query"> = {}, options?: CallOptions): Promise<QueryResponse> {
    return this.#c.call("EmailSubmission/query", args, options);
  }

  queryChanges(args: CallArgs<"EmailSubmission/queryChanges">, options?: CallOptions): Promise<QueryChangesResponse> {
    return this.#c.call("EmailSubmission/queryChanges", args, options);
  }

  set(args: CallArgs<"EmailSubmission/set">, options?: CallOptions): Promise<SetResponse<EmailSubmission>> {
    return this.#c.call("EmailSubmission/set", args, options);
  }
}

export class VacationResponseMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  async get(options?: CallOptions): Promise<VacationResponse> {
    const res = await this.#c.call("VacationResponse/get", { ids: ["singleton"] }, options);
    const value = res.list[0];
    if (!value) throw new JmapProtocolError("VacationResponse/get returned no singleton");
    return value;
  }

  async set(patch: Partial<Omit<VacationResponse, "id">>, options?: CallOptions): Promise<void> {
    const res = await this.#c.call("VacationResponse/set", { update: { singleton: patch } }, options);
    const error = res.notUpdated?.["singleton"];
    if (error) throw new JmapSetError("VacationResponse/set", "singleton", error);
  }
}
