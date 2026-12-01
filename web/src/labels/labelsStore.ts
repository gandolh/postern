import {
  isAbortError,
  JmapNetworkError,
  ObjectStore,
  SessionExpiredError,
  SignedOutError,
  syncObjects,
  type Id,
  type Mailbox,
  type MailboxRights,
  type MailboxRole,
  type MethodCaller,
  type StateChange,
  type SyncResult,
} from "@postern/jmap";
import { SYSTEM_VIEWS, type LabelRoute, type SystemView } from "../shell/router";
import { isSnoozedMailbox } from "../snooze/label";

export type SystemCount = "unread" | "total" | "none";

export interface SystemLabelInfo {
  view: SystemView;
  title: string;
  role: MailboxRole | null;
  count: SystemCount;
}

export const SYSTEM_LABELS: Readonly<Record<SystemView, SystemLabelInfo>> = {
  inbox: { view: "inbox", title: "Inbox", role: "inbox", count: "unread" },
  starred: { view: "starred", title: "Starred", role: null, count: "none" },
  snoozed: { view: "snoozed", title: "Snoozed", role: null, count: "none" },
  sent: { view: "sent", title: "Sent", role: "sent", count: "none" },
  drafts: { view: "drafts", title: "Drafts", role: "drafts", count: "total" },
  spam: { view: "spam", title: "Spam", role: "junk", count: "unread" },
  trash: { view: "trash", title: "Trash", role: "trash", count: "none" },
  all: { view: "all", title: "All Mail", role: "archive", count: "none" },
};

const VIEW_BY_ROLE = new Map<string, SystemView>(
  SYSTEM_VIEWS.flatMap((view) => {
    const role = SYSTEM_LABELS[view].role;
    return role ? [[role, view] as const] : [];
  }),
);

export function viewForRole(role: MailboxRole | null | undefined): SystemView | undefined {
  return role ? VIEW_BY_ROLE.get(role) : undefined;
}

export interface Label {
  id: Id;
  name: string;
  title: string;
  path: string;
  parentId: Id | null;
  role: MailboxRole | null;
  system: SystemView | null;
  sortOrder: number;
  isSubscribed: boolean;
  unreadThreads: number;
  totalThreads: number;
  unreadEmails: number;
  totalEmails: number;
  myRights: MailboxRights;
}

export interface LabelNode {
  label: Label;
  depth: number;
  children: LabelNode[];
}

export interface SystemEntry extends SystemLabelInfo {
  label: Label | undefined;
  badge: number | null;
}

export type LabelsStatus = "loading" | "ready" | "error";

export interface LabelsSnapshot {
  status: LabelsStatus;
  error: unknown;
  offline: boolean;
  state: string | null;
  labels: readonly Label[];
  byId: ReadonlyMap<Id, Label>;
  system: Readonly<Record<SystemView, SystemEntry>>;
  tree: readonly LabelNode[];
  hidden: readonly LabelNode[];
}

function byOrder(a: Label, b: Label): number {
  return (
    a.sortOrder - b.sortOrder ||
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) ||
    (a.id < b.id ? -1 : 1)
  );
}

function pathOf(mailbox: Mailbox, byId: ReadonlyMap<Id, Mailbox>): string {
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
  return parts.join("/");
}

function systemBadge(info: SystemLabelInfo, label: Label | undefined): number | null {
  if (!label) return null;
  const n = info.count === "unread" ? label.unreadThreads : info.count === "total" ? label.totalEmails : 0;
  return n > 0 ? n : null;
}

export function buildLabels(
  mailboxes: readonly Mailbox[],
): Pick<LabelsSnapshot, "labels" | "byId" | "system" | "tree" | "hidden"> {
  const mailboxById = new Map<Id, Mailbox>(mailboxes.map((m) => [m.id, m]));

  const systemByView = new Map<SystemView, Label>();
  const all: Label[] = [];
  const sorted = [...mailboxes].sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1));
  for (const m of sorted) {
    let system = viewForRole(m.role) ?? (isSnoozedMailbox(m) ? "snoozed" : null);
    if (system && systemByView.has(system)) system = null;
    const label: Label = {
      id: m.id,
      name: m.name,
      title: system ? SYSTEM_LABELS[system].title : m.name,
      path: pathOf(m, mailboxById),
      parentId: m.parentId,
      role: m.role,
      system,
      sortOrder: m.sortOrder,
      isSubscribed: m.isSubscribed,
      unreadThreads: m.unreadThreads,
      totalThreads: m.totalThreads,
      unreadEmails: m.unreadEmails,
      totalEmails: m.totalEmails,
      myRights: m.myRights,
    };
    if (system) systemByView.set(system, label);
    all.push(label);
  }

  const system = Object.fromEntries(
    SYSTEM_VIEWS.map((view) => {
      const info = SYSTEM_LABELS[view];
      const label = systemByView.get(view);
      return [view, { ...info, label, badge: systemBadge(info, label) } satisfies SystemEntry];
    }),
  ) as Record<SystemView, SystemEntry>;

  const users = all.filter((l) => l.system === null);
  const userIds = new Set(users.map((l) => l.id));
  const childrenOf = new Map<Id | null, Label[]>();
  for (const label of users) {
    const parent = label.parentId && userIds.has(label.parentId) && label.parentId !== label.id ? label.parentId : null;
    const list = childrenOf.get(parent) ?? [];
    list.push(label);
    childrenOf.set(parent, list);
  }
  const placed = new Set<Id>();
  const grow = (label: Label, depth: number): LabelNode => {
    placed.add(label.id);
    const children = (childrenOf.get(label.id) ?? []).filter((c) => !placed.has(c.id)).sort(byOrder);
    return { label, depth, children: children.map((c) => grow(c, depth + 1)) };
  };
  const roots = (childrenOf.get(null) ?? []).sort(byOrder).map((l) => grow(l, 0));
  for (const label of users.filter((l) => !placed.has(l.id)).sort(byOrder)) {
    if (!placed.has(label.id)) roots.push(grow(label, 0));
  }

  const tree = roots.filter((n) => n.label.isSubscribed);
  const hidden = roots.filter((n) => !n.label.isSubscribed);

  const flatten = (nodes: readonly LabelNode[]): Label[] => nodes.flatMap((n) => [n.label, ...flatten(n.children)]);
  const ordered = [
    ...SYSTEM_VIEWS.flatMap((v) => {
      const system = systemByView.get(v);
      return system ? [system] : [];
    }),
    ...flatten(tree),
    ...flatten(hidden),
  ];
  return { labels: ordered, byId: new Map(ordered.map((l) => [l.id, l])), system, tree, hidden };
}

export interface ResolvedLabel {
  route: LabelRoute;
  title: string;
  view: SystemView | null;
  label: Label | undefined;
  mailboxId: Id | undefined;
  keyword: "$flagged" | undefined;
}

export function resolveLabelRoute(
  route: LabelRoute,
  snapshot: Pick<LabelsSnapshot, "byId" | "system">,
): ResolvedLabel | null {
  if (route.kind === "system") {
    const entry = snapshot.system[route.view];
    return {
      route,
      title: entry.title,
      view: route.view,
      label: entry.label,
      mailboxId: entry.label?.id,
      keyword: route.view === "starred" ? "$flagged" : undefined,
    };
  }
  const label = snapshot.byId.get(route.labelId);
  if (!label) return null;
  return { route, title: label.title, view: label.system, label, mailboxId: label.id, keyword: undefined };
}

const EMPTY = buildLabels([]);

export const INITIAL_LABELS: LabelsSnapshot = Object.freeze({
  status: "loading",
  error: null,
  offline: false,
  state: null,
  ...EMPTY,
});

function isQuiet(err: unknown): boolean {
  return isAbortError(err) || err instanceof SessionExpiredError || err instanceof SignedOutError;
}

export class LabelsStore {
  readonly #client: MethodCaller;
  readonly #accountId: () => Id;
  readonly #mailboxes = new ObjectStore<Mailbox>("Mailbox");
  readonly #listeners = new Set<() => void>();
  #snapshot: LabelsSnapshot = INITIAL_LABELS;
  #running: Promise<void> | null = null;
  #again = false;
  #disposed = false;

  constructor(client: MethodCaller, accountId: () => Id) {
    this.#client = client;
    this.#accountId = accountId;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): LabelsSnapshot => this.#snapshot;

  get state(): string | null {
    return this.#mailboxes.state;
  }

  snoozedId(): Id | undefined {
    return this.#snapshot.system.snoozed.label?.id;
  }

  mailboxIdForRole(role: MailboxRole): Id | undefined {
    const view = viewForRole(role);
    if (view) return this.#snapshot.system[view].label?.id;
    return this.#snapshot.labels.find((l) => l.role === role)?.id;
  }

  sync(): Promise<void> {
    if (this.#disposed) return Promise.resolve();
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    this.#running = (async () => {
      try {
        do {
          this.#again = false;
          await this.#syncOnce();
        } while (this.#again && !this.#disposed);
      } finally {
        this.#running = null;
      }
    })();
    return this.#running;
  }

  applyStateChange(change: StateChange): Promise<void> {
    const next = change.changed[this.#accountId()]?.["Mailbox"];
    if (next === undefined || next === this.#mailboxes.state) return Promise.resolve();
    return this.sync();
  }

  dispose(): void {
    this.#disposed = true;
  }

  activate(): void {
    this.#disposed = false;
  }

  async #syncOnce(): Promise<void> {
    let result: SyncResult;
    try {
      result = await syncObjects(this.#client, "Mailbox", this.#mailboxes);
      if (result.status === "cannotCalculateChanges") {
        result = await syncObjects(this.#client, "Mailbox", this.#mailboxes);
      }
    } catch (err) {
      if (isQuiet(err)) return;
      this.#publish({
        ...this.#snapshot,
        status: this.#snapshot.status === "ready" ? "ready" : "error",
        error: err,
        offline: err instanceof JmapNetworkError,
      });
      return;
    }
    if (result.status === "unchanged" && this.#snapshot.status === "ready" && this.#snapshot.error === null) return;
    this.#publish({
      status: "ready",
      error: null,
      offline: false,
      state: this.#mailboxes.state,
      ...buildLabels(this.#mailboxes.values()),
    });
  }

  #publish(snapshot: LabelsSnapshot): void {
    if (this.#disposed) return;
    this.#snapshot = snapshot;
    for (const listener of [...this.#listeners]) listener();
  }
}
