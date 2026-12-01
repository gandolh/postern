import type { CallArgs } from "../request.js";
import type {
  ChangesResponse,
  GetResponse,
  Id,
  QueryChangesResponse,
  QueryResponse,
  SetResponse,
} from "../types/core.js";
import type { Mailbox, MailboxChangesResponse, MailboxRole, Thread } from "../types/mail.js";
import type { CallOptions, ChangesOptions, MethodCaller } from "./caller.js";

export class MailboxMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"Mailbox/get"> = {}, options?: CallOptions): Promise<GetResponse<Mailbox>> {
    return this.#c.call("Mailbox/get", args, options);
  }

  async all(options?: CallOptions): Promise<Mailbox[]> {
    return (await this.get({ ids: null }, options)).list;
  }

  changes(sinceState: string, options: ChangesOptions = {}): Promise<MailboxChangesResponse> {
    return this.#c.call("Mailbox/changes", { sinceState, maxChanges: options.maxChanges }, options);
  }

  query(args: CallArgs<"Mailbox/query"> = {}, options?: CallOptions): Promise<QueryResponse> {
    return this.#c.call("Mailbox/query", args, options);
  }

  queryChanges(args: CallArgs<"Mailbox/queryChanges">, options?: CallOptions): Promise<QueryChangesResponse> {
    return this.#c.call("Mailbox/queryChanges", args, options);
  }

  set(args: CallArgs<"Mailbox/set">, options?: CallOptions): Promise<SetResponse<Mailbox>> {
    return this.#c.call("Mailbox/set", args, options);
  }
}

export class ThreadMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"Thread/get">, options?: CallOptions): Promise<GetResponse<Thread>> {
    return this.#c.call("Thread/get", args, options);
  }

  changes(sinceState: string, options: ChangesOptions = {}): Promise<ChangesResponse> {
    return this.#c.call("Thread/changes", { sinceState, maxChanges: options.maxChanges }, options);
  }
}

export function findByRole<M extends Pick<Mailbox, "role">>(mailboxes: readonly M[], role: MailboxRole): M | undefined {
  return mailboxes.find((m) => m.role === role);
}

export function mailboxPath<M extends Pick<Mailbox, "id" | "name" | "parentId">>(
  mailbox: M,
  all: readonly M[],
  separator = "/",
): string {
  const byId = new Map<Id, M>(all.map((m) => [m.id, m]));
  const parts = [mailbox.name];
  const seen = new Set<Id>([mailbox.id]);
  let parent = mailbox.parentId;
  while (parent && !seen.has(parent)) {
    const p = byId.get(parent);
    if (!p) break;
    parts.unshift(p.name);
    seen.add(p.id);
    parent = p.parentId;
  }
  return parts.join(separator);
}
