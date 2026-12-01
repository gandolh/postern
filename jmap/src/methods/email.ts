import type { CallArgs } from "../request.js";
import type {
  ChangesResponse,
  GetResponse,
  Id,
  PatchObject,
  QueryChangesResponse,
  QueryResponse,
  SetResponse,
} from "../types/core.js";
import type { Email, EmailImportResponse, SearchSnippetGetResponse } from "../types/mail.js";
import type { CallOptions, ChangesOptions, MethodCaller } from "./caller.js";

export interface QueryAndGetResult {
  query: QueryResponse;
  list: Email[];
  notFound: Id[];
}

export class EmailMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"Email/get">, options?: CallOptions): Promise<GetResponse<Email>> {
    return this.#c.call("Email/get", args, options);
  }

  query(args: CallArgs<"Email/query">, options?: CallOptions): Promise<QueryResponse> {
    return this.#c.call("Email/query", args, options);
  }

  changes(sinceState: string, options: ChangesOptions = {}): Promise<ChangesResponse> {
    return this.#c.call("Email/changes", { sinceState, maxChanges: options.maxChanges }, options);
  }

  queryChanges(args: CallArgs<"Email/queryChanges">, options?: CallOptions): Promise<QueryChangesResponse> {
    return this.#c.call("Email/queryChanges", args, options);
  }

  set(args: CallArgs<"Email/set">, options?: CallOptions): Promise<SetResponse<Email>> {
    return this.#c.call("Email/set", args, options);
  }

  import(args: CallArgs<"Email/import">, options?: CallOptions): Promise<EmailImportResponse> {
    return this.#c.call("Email/import", args, options);
  }

  setKeywords(
    ids: readonly Id[],
    keywords: Record<string, boolean>,
    options?: CallOptions,
  ): Promise<SetResponse<Email>> {
    const patch: PatchObject = {};
    for (const [keyword, on] of Object.entries(keywords))
      patch[`keywords/${escapePointer(keyword)}`] = on ? true : null;
    const update: Record<Id, PatchObject> = {};
    for (const id of ids) update[id] = patch;
    return this.set({ update }, options);
  }

  async queryAndGet(
    query: CallArgs<"Email/query">,
    get: Omit<CallArgs<"Email/get">, "ids" | "#ids"> = {},
    options?: CallOptions,
  ): Promise<QueryAndGetResult> {
    const r = this.#c.request();
    const q = r.call("Email/query", query);
    const g = r.call("Email/get", { ...get, ids: q.ref("/ids") });
    const res = await r.send(options);
    const queryRes = res.get(q);
    const got = res.get(g);
    const byId = new Map(got.list.map((e) => [e.id, e]));
    const list = queryRes.ids.map((id) => byId.get(id)).filter((e): e is Email => e !== undefined);
    return { query: queryRes, list, notFound: got.notFound ?? [] };
  }
}

export class SearchSnippetMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"SearchSnippet/get">, options?: CallOptions): Promise<SearchSnippetGetResponse> {
    return this.#c.call("SearchSnippet/get", args, options);
  }
}

/** Escape a JSON Pointer segment (RFC 6901): `~` → `~0`, `/` → `~1`. */
export function escapePointer(segment: string): string {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
