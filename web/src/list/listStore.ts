import {
  ObjectStore,
  QueryStore,
  syncObjects,
  syncQuery,
  type Email,
  type EmailComparator,
  type EmailProperty,
  type GetResponse,
  type Id,
  type MethodCaller,
  type PatchObject,
  type QueryResponse,
  type SearchSnippet,
  type StateChange,
  type Thread,
} from "@postern/jmap";
import { subscribeMailChanges } from "../actions/bus";
import { applyPatch } from "../actions/patches";
import { isQuietError } from "../actions/runner";
import type { ConversationRow, ListQuery, ListSnapshot, RowMessage } from "./types";

export const PAGE_SIZE = 50;

export const ROW_PROPERTIES = [
  "threadId",
  "from",
  "subject",
  "preview",
  "receivedAt",
  "keywords",
  "mailboxIds",
  "hasAttachment",
] as const satisfies readonly EmailProperty[];

export const MESSAGE_PROPERTIES = [
  "threadId",
  "from",
  "to",
  "keywords",
  "mailboxIds",
  "receivedAt",
] as const satisfies readonly EmailProperty[];

export const MESSAGE_ROW_PROPERTIES = [...new Set([...ROW_PROPERTIES, ...MESSAGE_PROPERTIES])] as EmailProperty[];

export const NEWEST_FIRST: EmailComparator[] = [{ property: "receivedAt", isAscending: false }];

const RETRY_AFTER_MS = 3000;

const INITIAL: ListSnapshot = Object.freeze({ status: "loading", error: null, rows: [], total: 0, complete: false });

interface RowBase {
  emailId: Id;
  threadId: Id;
  subject: string;
  preview: string;
  receivedAt: string;
  hasAttachment: boolean;
  snippet?: SearchSnippet;
}

type RowEmail = Partial<Pick<Email, "id" | "threadId" | "subject" | "preview" | "receivedAt" | "hasAttachment">>;

interface Page {
  query: QueryResponse;
  rows: RowEmail[];
  threads: Thread[];
  messages: GetResponse<RowMessage>;
  snippets: SearchSnippet[];
}

type PageOutcome = "ok" | "stale" | "failed";

function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export interface ListStoreOptions {
  accountId?: () => Id | undefined;
  pageSize?: number;
  conversationView?: boolean;
}

export class ListStore {
  readonly query: ListQuery;
  readonly #caller: MethodCaller;
  readonly #accountId: () => Id | undefined;
  readonly #pageSize: number;
  readonly #byConversation: boolean;
  readonly #ids: QueryStore;
  readonly #messages = new ObjectStore<RowMessage>("Email");
  readonly #bases = new Map<Id, RowBase>();
  readonly #threads = new Map<Id, Id[]>();
  #rows = new Map<Id, ConversationRow>();
  readonly #pending = new Set<Id>();
  #localVersion = 0;
  #snapshot: ListSnapshot = INITIAL;
  readonly #listeners = new Set<() => void>();
  #queue: Promise<unknown> = Promise.resolve();
  #wanted = 0;
  #pumping = false;
  #started = false;
  #disposed = false;
  #silent = false;
  #failedAt = 0;
  #refreshQueued: Promise<void> | null = null;
  #unsubscribeBus: (() => void) | null = null;

  constructor(caller: MethodCaller, query: ListQuery, options: ListStoreOptions = {}) {
    this.#caller = caller;
    this.query = query;
    this.#accountId = options.accountId ?? (() => undefined);
    this.#pageSize = options.pageSize ?? PAGE_SIZE;
    this.#byConversation = options.conversationView ?? true;
    this.#ids = new QueryStore(QueryStore.keyOf(this.#queryArgs()));
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): ListSnapshot => this.#snapshot;

  get pageSize(): number {
    return this.#pageSize;
  }

  get conversationView(): boolean {
    return this.#byConversation;
  }

  get emailState(): string | null {
    return this.#messages.state;
  }

  start(): void {
    this.#listen();
    if (this.#started) return;
    this.#started = true;
    this.ensureLoaded(this.#pageSize);
  }

  ensureLoaded(count: number): void {
    this.#wanted = Math.max(this.#wanted, count);
    if (Date.now() - this.#failedAt < RETRY_AFTER_MS) return;
    void this.#pump();
  }

  retry(): void {
    this.#failedAt = 0;
    if (this.#snapshot.status === "error") this.#publish({ ...INITIAL });
    void this.#pump();
  }

  refresh(): Promise<void> {
    if (this.#snapshot.status !== "ready") {
      void this.#pump();
      return Promise.resolve();
    }
    this.#refreshQueued ??= this.#exclusive(async () => {
      this.#refreshQueued = null;
      await this.#refreshNow();
    });
    return this.#refreshQueued;
  }

  applyStateChange(change: StateChange): Promise<void> {
    const accountId = this.#accountId();
    const next = accountId === undefined ? undefined : change.changed[accountId]?.["Email"];
    if (next === undefined || next === this.#messages.state) return Promise.resolve();
    return this.refresh();
  }

  async allConversations(): Promise<ConversationRow[]> {
    const { filter, sort, collapseThreads } = this.#queryArgs();
    const repIds: Id[] = [];
    for (let position = 0; ;) {
      const res = await this.#caller.call("Email/query", { filter, sort, collapseThreads, position, limit: 1000 });
      repIds.push(...res.ids);
      position += res.ids.length;
      if (
        res.ids.length === 0 ||
        res.ids.length < (res.limit ?? 1000) ||
        (res.total !== undefined && position >= res.total)
      )
        break;
    }
    if (repIds.length === 0) return [];
    if (!this.#byConversation) {
      const got = (await this.#caller.call("Email/get", { ids: repIds, properties: [...MESSAGE_ROW_PROPERTIES] }))
        .list as (RowEmail & RowMessage)[];
      const byId = new Map(got.map((e) => [e.id, e]));
      return repIds.flatMap((id) => {
        const e = byId.get(id);
        return e ? [messageRow(e)] : [];
      });
    }
    const reps = await this.#caller.call("Email/get", { ids: repIds, properties: [...ROW_PROPERTIES] });
    const threadIds = [...new Set(reps.list.map((e) => e.threadId))];
    const threads = await this.#caller.call("Thread/get", { ids: threadIds });
    const messages = await this.#getMessages(threads.list.flatMap((t) => t.emailIds));
    const byId = new Map(messages.list.map((m) => [m.id, m]));
    const emailsOf = new Map(threads.list.map((t) => [t.id, t.emailIds]));
    const repById = new Map(reps.list.map((e) => [e.id, e]));
    const seen = new Set<Id>();
    const out: ConversationRow[] = [];
    for (const id of repIds) {
      const rep = repById.get(id);
      if (!rep || seen.has(rep.threadId)) continue;
      seen.add(rep.threadId);
      const list = (emailsOf.get(rep.threadId) ?? []).flatMap((m) => (byId.has(m) ? [byId.get(m) as RowMessage] : []));
      out.push({
        id: rep.threadId,
        conversationId: rep.threadId,
        emailId: rep.id,
        subject: rep.subject ?? "",
        preview: rep.preview ?? "",
        receivedAt: rep.receivedAt ?? "",
        hasAttachment: rep.hasAttachment ?? false,
        messages: list,
      });
    }
    return out;
  }

  dispose(): void {
    this.#disposed = true;
    this.#unsubscribeBus?.();
    this.#unsubscribeBus = null;
  }

  activate(): void {
    this.#disposed = false;
    if (this.#started) {
      this.#listen();
      void this.#pump();
    }
  }

  #listen(): void {
    this.#unsubscribeBus ??= subscribeMailChanges((change) => {
      if (change.kind === "patch") this.#applyLocal(change.update);
      else void this.refresh();
    });
  }

  #queryArgs() {
    return {
      filter: this.query.filter,
      sort: this.query.sort ?? NEWEST_FIRST,
      collapseThreads: this.#byConversation,
      calculateTotal: true,
    };
  }

  #exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(fn);
    this.#queue = run.catch(() => undefined);
    return run;
  }

  async #pump(): Promise<void> {
    if (this.#pumping) return;
    this.#pumping = true;
    let stale = 0;
    try {
      while (!this.#disposed && this.#snapshot.status !== "error") {
        const loaded = this.#ids.queryState !== null;
        const total = this.#ids.total ?? Infinity;
        if (loaded && (this.#ids.ids.length >= total || this.#ids.ids.length >= this.#wanted)) break;
        const outcome = await this.#exclusive(async () => {
          const result = await this.#loadPage();
          if (result === "stale") await this.#refreshNow();
          return result;
        });
        if (outcome === "failed") break;
        stale = outcome === "stale" ? stale + 1 : 0;
        if (stale > 5) break;
      }
    } finally {
      this.#pumping = false;
    }
  }

  async #loadPage(): Promise<PageOutcome> {
    const position = this.#ids.queryState === null ? 0 : this.#ids.ids.length;
    let page: Page;
    try {
      page = await this.#fetchPage(position);
    } catch (err) {
      this.#fail(err);
      return "failed";
    }
    if (this.#ids.queryState !== null && page.query.queryState !== this.#ids.queryState) return "stale";
    this.#ids.applyQuery(page.query);
    this.#messages.put(page.messages);
    this.#addRows(page.rows, page.threads, page.snippets);
    this.#publish();
    return "ok";
  }

  async #fetchPage(position: number): Promise<Page> {
    if (!this.#byConversation) return this.#fetchMessagePage(position);
    const r = this.#caller.request();
    const args = this.#queryArgs();
    const q = r.call("Email/query", { ...args, position, limit: this.#pageSize });
    const g = r.call("Email/get", { ids: q.ref("/ids"), properties: [...ROW_PROPERTIES] });
    const t = r.call("Thread/get", { ids: g.ref<Id[]>("/list/*/threadId") });
    const m = r.call("Email/get", { ids: t.ref<Id[]>("/list/*/emailIds"), properties: [...MESSAGE_PROPERTIES] });
    const s = this.query.searchSnippets
      ? r.call("SearchSnippet/get", { filter: args.filter, emailIds: q.ref("/ids") })
      : null;
    const res = await r.send();
    const query = res.get(q);
    const rows = res.get(g).list;
    const threads = res.get(t).list;
    const messages = res.error(m)
      ? await this.#getMessages(threads.flatMap((x) => x.emailIds))
      : (res.get(m) as unknown as GetResponse<RowMessage>);
    const snippets = s && !res.error(s) ? res.get(s).list : [];
    return { query, rows, threads, messages, snippets };
  }

  async #fetchMessagePage(position: number): Promise<Page> {
    const r = this.#caller.request();
    const args = this.#queryArgs();
    const q = r.call("Email/query", { ...args, position, limit: this.#pageSize });
    const g = r.call("Email/get", { ids: q.ref("/ids"), properties: [...MESSAGE_ROW_PROPERTIES] });
    const s = this.query.searchSnippets
      ? r.call("SearchSnippet/get", { filter: args.filter, emailIds: q.ref("/ids") })
      : null;
    const res = await r.send();
    const got = res.get(g);
    return {
      query: res.get(q),
      rows: got.list,
      threads: [],
      messages: got as unknown as GetResponse<RowMessage>,
      snippets: s && !res.error(s) ? res.get(s).list : [],
    };
  }

  async #getMessages(ids: Id[]): Promise<GetResponse<RowMessage>> {
    return await this.#caller.call("Email/get", {
      ids,
      properties: [...MESSAGE_PROPERTIES],
    });
  }

  async #fetchRows(repIds: readonly Id[], threadIds: readonly Id[]): Promise<void> {
    if (!this.#byConversation) return this.#fetchMessageRows(repIds);
    for (let i = 0; i < Math.max(repIds.length, threadIds.length ? 1 : 0); i += this.#pageSize) {
      const chunk = repIds.slice(i, i + this.#pageSize);
      const r = this.#caller.request();
      const g = chunk.length ? r.call("Email/get", { ids: [...chunk], properties: [...ROW_PROPERTIES] }) : null;
      const t = g ? r.call("Thread/get", { ids: g.ref<Id[]>("/list/*/threadId") }) : null;
      const m = t
        ? r.call("Email/get", { ids: t.ref<Id[]>("/list/*/emailIds"), properties: [...MESSAGE_PROPERTIES] })
        : null;
      const s =
        g && this.query.searchSnippets
          ? r.call("SearchSnippet/get", { filter: this.query.filter, emailIds: [...chunk] })
          : null;
      const more = i === 0 && threadIds.length ? r.call("Thread/get", { ids: [...threadIds] }) : null;
      const moreMessages = more
        ? r.call("Email/get", { ids: more.ref<Id[]>("/list/*/emailIds"), properties: [...MESSAGE_PROPERTIES] })
        : null;
      const res = await r.send();
      const threads: Thread[] = [];
      if (g && t && m) {
        threads.push(...res.get(t).list);
        const messages = res.error(m)
          ? await this.#getMessages(res.get(t).list.flatMap((x) => x.emailIds))
          : (res.get(m) as unknown as GetResponse<RowMessage>);
        this.#messages.put(messages);
        this.#addRows(res.get(g).list, res.get(t).list, s && !res.error(s) ? res.get(s).list : []);
      }
      if (more && moreMessages) {
        const list = res.get(more).list;
        const messages = res.error(moreMessages)
          ? await this.#getMessages(list.flatMap((x) => x.emailIds))
          : (res.get(moreMessages) as unknown as GetResponse<RowMessage>);
        this.#messages.put(messages);
        for (const thread of list) this.#threads.set(thread.id, thread.emailIds);
      }
    }
  }

  async #fetchMessageRows(ids: readonly Id[]): Promise<void> {
    for (let i = 0; i < ids.length; i += this.#pageSize) {
      const chunk = ids.slice(i, i + this.#pageSize);
      const r = this.#caller.request();
      const g = r.call("Email/get", { ids: [...chunk], properties: [...MESSAGE_ROW_PROPERTIES] });
      const s = this.query.searchSnippets
        ? r.call("SearchSnippet/get", { filter: this.query.filter, emailIds: [...chunk] })
        : null;
      const res = await r.send();
      const got = res.get(g);
      this.#messages.put(got);
      this.#addRows(got.list, [], s && !res.error(s) ? res.get(s).list : []);
    }
  }

  #addRows(rows: readonly RowEmail[], threads: readonly Thread[], snippets: readonly SearchSnippet[]): void {
    for (const thread of threads) this.#threads.set(thread.id, thread.emailIds);
    const snippetOf = new Map(snippets.map((s) => [s.emailId, s]));
    for (const row of rows) {
      if (!row.id || !row.threadId) continue;
      const snippet = snippetOf.get(row.id);
      this.#bases.set(row.id, {
        emailId: row.id,
        threadId: row.threadId,
        subject: row.subject ?? "",
        preview: row.preview ?? "",
        receivedAt: row.receivedAt ?? "",
        hasAttachment: row.hasAttachment ?? false,
        ...(snippet ? { snippet } : {}),
      });
    }
  }

  async #refreshNow(): Promise<void> {
    if (this.#ids.queryState === null || this.#messages.state === null) return;
    const held = this.#ids.ids.length;
    const localAtStart = this.#localVersion;
    try {
      const objects = await syncObjects(this.#caller, "Email", this.#messages, { properties: [...MESSAGE_PROPERTIES] });
      if (objects.status === "cannotCalculateChanges") return await this.#reloadNow(held);
      const query = await syncQuery(this.#caller, "Email/query", this.#queryArgs(), this.#ids);
      if (query.status === "cannotCalculateChanges") return await this.#reloadNow(held);

      const threadsToFetch = new Set<Id>();
      if (objects.status === "changed") {
        for (const id of objects.created) {
          const message = this.#messages.get(id);
          if (message && this.#threads.has(message.threadId)) threadsToFetch.add(message.threadId);
        }
        if (objects.destroyed.length > 0) {
          const gone = new Set(objects.destroyed);
          for (const [threadId, ids] of this.#threads) {
            if (ids.some((id) => gone.has(id)))
              this.#threads.set(
                threadId,
                ids.filter((id) => !gone.has(id)),
              );
          }
        }
      }
      const missing = this.#ids.ids.filter((id) => !this.#bases.has(id));
      if (missing.length > 0 || threadsToFetch.size > 0) await this.#fetchRows(missing, [...threadsToFetch]);
    } catch (err) {
      this.#fail(err);
      return;
    }
    if (this.#localVersion === localAtStart) this.#pending.clear();
    this.#publish();
  }

  async #reloadNow(held: number): Promise<void> {
    const target = Math.max(held, this.#pageSize);
    this.#ids.clear();
    this.#messages.clear();
    this.#threads.clear();
    this.#silent = true;
    try {
      for (let attempts = 0; attempts < 5;) {
        const total = this.#ids.total ?? Infinity;
        if (this.#ids.queryState !== null && this.#ids.ids.length >= Math.min(target, total)) break;
        const outcome = await this.#loadPage();
        if (outcome === "failed") return;
        if (outcome === "stale") {
          attempts++;
          this.#ids.clear();
          this.#messages.clear();
          this.#threads.clear();
        }
      }
    } finally {
      this.#silent = false;
    }
    this.#pending.clear();
    this.#publish();
  }

  #applyLocal(update: Readonly<Record<Id, PatchObject>>): void {
    const state = this.#messages.state;
    if (state === null) return;
    let touched = false;
    for (const [id, patch] of Object.entries(update)) {
      const message = this.#messages.get(id);
      if (!message) continue;
      const next = applyPatch(message, patch);
      if (next === message) continue;
      this.#messages.put({ state, list: [next], notFound: [] });
      this.#pending.add(this.#byConversation ? message.threadId : message.id);
      touched = true;
    }
    if (!touched) return;
    this.#localVersion++;
    this.#publish();
  }

  #fail(err: unknown): void {
    if (isQuietError(err)) return;
    this.#failedAt = Date.now();
    this.#publish(
      this.#snapshot.status === "ready"
        ? { ...this.#snapshot, error: err }
        : { ...INITIAL, status: "error", error: err },
    );
  }

  #build(): ListSnapshot {
    const rows: ConversationRow[] = [];
    const next = new Map<Id, ConversationRow>();
    const seen = new Set<Id>();
    let hidden = 0;
    const byConversation = this.#byConversation;
    for (const repId of this.#ids.ids) {
      const base = this.#bases.get(repId);
      if (!base) continue;
      const key = byConversation ? base.threadId : repId;
      if (seen.has(key)) continue;
      seen.add(key);
      const ids = (byConversation && this.#threads.get(base.threadId)) || [repId];
      const messages = ids.flatMap((id) => {
        const m = this.#messages.get(id);
        return m ? [m] : [];
      });
      if (messages.length === 0) {
        hidden++;
        continue;
      }
      let row = this.#rows.get(repId);
      if (!row || row.snippet !== base.snippet || !sameItems(row.messages, messages)) {
        row = {
          id: key,
          conversationId: base.threadId,
          emailId: repId,
          subject: base.subject,
          preview: base.preview,
          receivedAt: base.receivedAt,
          hasAttachment: base.hasAttachment,
          messages,
          ...(base.snippet ? { snippet: base.snippet } : {}),
        };
      }
      next.set(repId, row);
      const matches = this.query.matches;
      if (matches && this.#pending.has(key) && !messages.some(matches)) {
        hidden++;
        continue;
      }
      rows.push(row);
    }
    this.#rows = next;
    const serverTotal = this.#ids.total ?? this.#ids.ids.length;
    return {
      status: "ready",
      error: null,
      rows,
      total: Math.max(rows.length, serverTotal - hidden),
      complete: this.#ids.ids.length >= serverTotal,
    };
  }

  #publish(snapshot?: ListSnapshot): void {
    if (this.#disposed || this.#silent) return;
    this.#snapshot = snapshot ?? this.#build();
    for (const listener of [...this.#listeners]) listener();
  }
}

function messageRow(e: RowEmail & RowMessage): ConversationRow {
  return {
    id: e.id,
    conversationId: e.threadId,
    emailId: e.id,
    subject: e.subject ?? "",
    preview: e.preview ?? "",
    receivedAt: e.receivedAt ?? "",
    hasAttachment: e.hasAttachment ?? false,
    messages: [e],
  };
}
