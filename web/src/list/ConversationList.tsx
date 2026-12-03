import { JmapNetworkError, type Id } from "@postern/jmap";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { isImportant, isStarred, isUnread, shownMessages, type ConversationScope } from "../actions/conversation";
import { capitalised, nounFor, rowNoun } from "../actions/copy";
import { snoozedUntil } from "../snooze/keyword";
import type { MailActions } from "../actions/runner";
import { undoLast } from "../actions/undo";
import { useMailActions } from "../actions/useMailActions";
import { useAccount, useJmap } from "../auth";
import { useLabels } from "../labels/useLabels";
import { useListGestures } from "../mobile/useListGestures";
import { usePrefs } from "../prefs/usePrefs";
import { appear, collapse, fadeIn, flip, motionOk, rowChanges, type RowPlace } from "../lib/motion";
import {
  formatRoute,
  navigate,
  withConversation,
  withoutConversation,
  type LabelRoute,
  type MailRoute,
} from "../shell/router";
import { ConnectionLost, EmptyState, ListSkeleton } from "../shell/states";
import { useMinuteClock } from "./clock";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useLastPresent } from "../components/ui/useLastPresent";
import type { ListController, SelectKind } from "./controller";
import type { ChipLabel } from "./format";
import type { ListStore } from "./listStore";
import { forgetMessageRows, holdMessageRows, messageRowRoute } from "./openMessage";
import { setActiveList } from "./registry";
import { rememberOpened, takeReturnFocus } from "./returnFocus";
import { ConversationRowView, PlaceholderRow, type RowContext, type RowHandlers } from "./Row";
import { Toolbar } from "./Toolbar";
import type { ConversationRow, ListPresentation, ListQuery } from "./types";
import { useListStore } from "./useListStore";
import { useVirtualRows } from "./useVirtualRows";
import { Button } from "../components/ui/Button";

export interface ConversationListProps {
  query: ListQuery;
  presentation: ListPresentation;
  title: string;
  heading?: string;
  allLabel?: string;
  route: MailRoute;
  labelRoute: LabelRoute | null;
  emptyMessage: string;
  renderSubject?: (row: ConversationRow) => ReactNode;
}

interface Selection {
  ids: ReadonlySet<Id>;
  all: boolean;
  anchor: number | null;
}

const NO_SELECTION: Selection = { ids: new Set(), all: false, anchor: null };

const LOAD_AHEAD = 10;

interface Latest {
  rows: readonly ConversationRow[];
  selection: Selection;
  focusId: Id | null;
  presentation: ListPresentation;
  scope: ConversationScope;
  route: MailRoute;
  store: ListStore;
  actions: MailActions;
  scrollToIndex: (index: number) => void;
  conversationView: boolean;
}

interface Setters {
  setSelection: (update: Selection | ((s: Selection) => Selection)) => void;
  setFocusId: (id: Id | null) => void;
  setConfirming: (rows: readonly ConversationRow[] | null) => void;
}

export interface ListApi extends ListController {
  selectAllMatching(): void;
  toggleAll(): void;
  setRead(read: boolean): Promise<void>;
  setStar(on: boolean): Promise<void>;
  setImportant(on: boolean): Promise<void>;
  snooze(at: Date): Promise<void>;
  unsnooze(): Promise<void>;
  confirmDelete(rows: readonly ConversationRow[]): Promise<void>;
}

function makeApi(
  get: () => Latest,
  set: Setters,
  requestFocus: () => void,
  hush: (refreshing: Promise<unknown>) => void,
): { api: ListApi; handlers: RowHandlers } {
  const selected = (): ConversationRow[] => {
    const { selection, rows } = get();
    return selection.all ? [...rows] : rows.filter((r) => selection.ids.has(r.id));
  };

  const targets = async (): Promise<ConversationRow[]> => {
    const { selection, rows, focusId, store } = get();
    if (selection.all) return store.allConversations();
    const picked = selected();
    if (picked.length > 0) return picked;
    const focused = rows.find((r) => r.id === focusId);
    return focused ? [focused] : [];
  };

  const leaving = async (
    only: readonly ConversationRow[] | undefined,
    run: (rows: readonly ConversationRow[]) => Promise<unknown>,
  ) => {
    const rows = only ?? (await targets());
    if (rows.length === 0) return;
    if (!only) set.setSelection(NO_SELECTION);
    else {
      const gone = new Set(rows.map((r) => r.id));
      set.setSelection((s) =>
        s.all || [...s.ids].some((id) => gone.has(id))
          ? { ...s, all: false, ids: new Set([...s.ids].filter((id) => !gone.has(id))) }
          : s,
      );
    }
    const active = document.activeElement;
    if (active === document.body || active?.closest("[role='grid']")) {
      const gone = new Set(rows.map((r) => r.id));
      const all = get().rows;
      const last = all.reduce((at, r, i) => (gone.has(r.id) ? i : at), -1);
      const next = all.slice(last + 1).find((r) => !gone.has(r.id)) ?? [...all].reverse().find((r) => !gone.has(r.id));
      if (next) {
        requestFocus();
        set.setFocusId(next.id);
      }
    }
    await run(rows);
  };

  const staying = async (
    only: readonly ConversationRow[] | undefined,
    run: (rows: readonly ConversationRow[]) => Promise<unknown>,
  ) => {
    const rows = only ?? (await targets());
    if (rows.length > 0) await run(rows);
  };

  const focusRow = (id: Id) => {
    const index = get().rows.findIndex((r) => r.id === id);
    if (index < 0) return;
    requestFocus();
    set.setFocusId(id);
    get().scrollToIndex(index);
  };

  const toggleSelect = (id: Id | undefined, index?: number, range = false) => {
    const target = id ?? get().focusId;
    if (target === null) return;
    const at = index ?? get().rows.findIndex((r) => r.id === target);
    set.setSelection((sel) => {
      const { rows } = get();
      const ids = new Set(sel.all ? rows.map((r) => r.id) : sel.ids);
      const on = !ids.has(target);
      if (range && sel.anchor !== null && at >= 0) {
        const [from, to] = sel.anchor < at ? [sel.anchor, at] : [at, sel.anchor];
        for (let i = from; i <= to; i++) {
          const row = rows[i];
          if (!row) continue;
          if (on) ids.add(row.id);
          else ids.delete(row.id);
        }
      } else if (on) ids.add(target);
      else ids.delete(target);
      return { ids, all: false, anchor: at >= 0 ? at : null };
    });
  };

  const open = (id: Id | null | undefined) => {
    const target = id ?? get().focusId;
    if (!target) return;
    const { rows, route, conversationView } = get();
    const index = rows.findIndex((r) => r.id === target);
    const row = rows[index];
    set.setFocusId(target);
    rememberOpened(target, Math.max(0, index));
    if (row && !conversationView) navigate(messageRowRoute(route, row));
    else navigate(withConversation(route, row?.conversationId ?? target));
  };

  const archive = (only?: readonly ConversationRow[]) => {
    const { actions, scope, presentation } = get();
    if (!presentation.canArchive) return Promise.resolve();
    return leaving(only, (rows) => actions.archive(rows, scope));
  };

  const remove = (only?: readonly ConversationRow[]) => {
    const { actions, scope, presentation } = get();
    if (presentation.deleteForever) return staying(only, async (rows) => set.setConfirming(rows));
    return leaving(only, (rows) => actions.trash(rows, scope));
  };

  const setRead = (read: boolean, only?: readonly ConversationRow[], toast = true) => {
    const { actions, scope } = get();
    return staying(only, (rows) =>
      read ? actions.markRead(rows, scope, { toast }) : actions.markUnread(rows, scope, { toast }),
    );
  };

  const toggleStar = (only?: readonly ConversationRow[]) => {
    const { actions, scope } = get();
    return staying(only, (rows) =>
      rows.some((r) => isStarred(r, scope))
        ? actions.unstar(rows, scope, { toast: false })
        : actions.star(rows, scope, { toast: false }),
    );
  };

  const setImportant = (on: boolean, only?: readonly ConversationRow[], toast = true) => {
    const { actions, scope } = get();
    return staying(only, (rows) =>
      on ? actions.markImportant(rows, scope, { toast }) : actions.markNotImportant(rows, scope, { toast }),
    );
  };

  const select = (kind: SelectKind) => {
    const { rows, scope } = get();
    const pick: Record<SelectKind, () => readonly ConversationRow[]> = {
      all: () => rows,
      none: () => [],
      read: () => rows.filter((r) => !isUnread(r, scope)),
      unread: () => rows.filter((r) => isUnread(r, scope)),
      starred: () => rows.filter((r) => isStarred(r, scope)),
      unstarred: () => rows.filter((r) => !isStarred(r, scope)),
    };
    set.setSelection({ ids: new Set(pick[kind]().map((r) => r.id)), all: false, anchor: null });
  };

  const api: ListApi = {
    get focusedId() {
      return get().focusId;
    },
    get selectedIds() {
      return new Set(selected().map((r) => r.id));
    },
    get allSelected() {
      return get().selection.all;
    },
    get rows() {
      return get().rows;
    },
    focusRow,
    moveFocus(delta) {
      const { rows, focusId, store } = get();
      if (rows.length === 0) return;
      const at = rows.findIndex((r) => r.id === focusId);
      const from = at < 0 ? (delta > 0 ? -1 : rows.length) : at;
      const next = Math.max(0, Math.min(rows.length - 1, from + delta));
      if (next >= rows.length - LOAD_AHEAD) store.ensureLoaded(next + LOAD_AHEAD * 2);
      const row = rows[next];
      if (row) focusRow(row.id);
    },
    toggleSelect: (id) => toggleSelect(id),
    select,
    selectAllMatching: () => set.setSelection((s) => ({ ...s, all: true })),
    toggleAll: () => select(selected().length > 0 || get().selection.all ? "none" : "all"),
    open: (id) => open(id),
    targets,
    archive: () => archive(),
    trash: () => remove(),
    async confirmDelete(rows) {
      const { actions, scope } = get();
      set.setConfirming(null);
      set.setSelection(NO_SELECTION);
      await actions.deleteForever(rows, scope);
    },
    reportSpam() {
      const { actions, scope, presentation } = get();
      return leaving(undefined, (rows) =>
        presentation.notSpam ? actions.notSpam(rows, scope) : actions.reportSpam(rows, scope),
      );
    },
    markRead: () => setRead(true),
    markUnread: () => setRead(false),
    setRead: (read) => setRead(read),
    toggleStar: () => toggleStar(),
    setStar(on) {
      const { actions, scope } = get();
      return staying(undefined, (rows) => (on ? actions.star(rows, scope) : actions.unstar(rows, scope)));
    },
    markImportant: () => setImportant(true),
    markNotImportant: () => setImportant(false),
    setImportant: (on) => setImportant(on),
    snooze(at) {
      const { actions, scope } = get();
      return leaving(undefined, (rows) => actions.snooze(rows, scope, at));
    },
    unsnooze() {
      const { actions, scope } = get();
      return leaving(undefined, (rows) => actions.unsnooze(rows, scope));
    },
    refresh() {
      const refreshing = get().store.refresh();
      hush(refreshing);
      return refreshing;
    },
    undoLast,
  };

  const handlers: RowHandlers = {
    onSelect: (id, index, range) => toggleSelect(id, index, range),
    onOpen: (row) => open(row.id),
    onFocus: (id) => set.setFocusId(id),
    onStar: (row) => void toggleStar([row]),
    onImportant: (row) => void setImportant(!isImportant(row, get().scope), [row], false),
    onArchive: (row) => void archive([row]),
    onDelete: (row) => void remove([row]),
    onToggleRead: (row) => void setRead(isUnread(row, get().scope), [row]),
  };

  return { api, handlers };
}

class ListBehaviour {
  #latest: Latest | null = null;
  #focusRequested = false;
  #refreshing = 0;
  readonly api: ListApi;
  readonly handlers: RowHandlers;

  constructor(set: Setters) {
    const made = makeApi(
      () => this.#latest as Latest,
      set,
      () => {
        this.#focusRequested = true;
      },
      (refreshing) => {
        this.#refreshing++;
        const end = () => window.setTimeout(() => this.#refreshing--, 0);
        refreshing.then(end, end);
      },
    );
    this.api = made.api;
    this.handlers = made.handlers;
  }

  update(latest: Latest): void {
    this.#latest = latest;
  }

  get focusRequested(): boolean {
    return this.#focusRequested;
  }

  focusDone(): void {
    this.#focusRequested = false;
  }

  get refreshing(): boolean {
    return this.#refreshing > 0;
  }
}

interface RowFrame {
  store: ListStore;
  rows: readonly ConversationRow[];
  ids: readonly Id[];
  ready: boolean;
  start: number;
  scrollTop: number;
  places: ReadonlyMap<Id, RowPlace>;
}

function placesOf(group: HTMLElement | null, startOffset: number): Map<Id, RowPlace> {
  const out = new Map<Id, RowPlace>();
  if (!group) return out;
  const base = (group.parentElement?.offsetTop ?? 0) + startOffset;
  for (const child of group.children) {
    const el = child as HTMLElement;
    const id = el.dataset["rowId"];
    if (id) out.set(id, { el, top: base + el.offsetTop, height: el.offsetHeight });
  }
  return out;
}

function moveRows(prev: RowFrame, next: RowFrame, ghosts: HTMLElement | null): void {
  if (!prev.ready || !next.ready || prev.store !== next.store || prev.rows === next.rows) return;
  if (prev.scrollTop !== next.scrollTop || !motionOk()) return;
  const { left, appeared } = rowChanges(prev.ids, next.ids);
  if (left.size === 0 && appeared.size === 0) return;
  if (prev.ids.some((id, i) => i < prev.start && left.has(id))) return;
  if (next.ids.some((id, i) => i < next.start && appeared.has(id))) return;
  const gone = [...left].flatMap((id) => prev.places.get(id) ?? []);
  const come = [...appeared].flatMap((id) => next.places.get(id) ?? []);
  if (gone.length === 0 && come.length === 0) return;
  flip(prev.places, next.places);
  for (const place of gone) if (ghosts && place.el.dataset["swiping"] === undefined) collapse(ghosts, place);
  for (const place of come) appear(place.el);
}

let shownList: string | null = null;

export function ConversationList(props: ConversationListProps) {
  const { conversationView } = usePrefs().prefs;
  return (
    <ListBody key={conversationView ? "conversations" : "messages"} {...props} conversationView={conversationView} />
  );
}

function ListBody(props: ConversationListProps & { conversationView: boolean }) {
  const { query, presentation, title, route, emptyMessage, conversationView } = props;
  const client = useJmap();
  const { username } = useAccount();
  const labels = useLabels();
  const actions = useMailActions();
  const { store, snapshot } = useListStore(client, query, { conversationView });
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [focusId, setFocusId] = useState<Id | null>(null);
  const [confirming, setConfirming] = useState<readonly ConversationRow[] | null>(null);
  const shownConfirming = useLastPresent(confirming);
  const now = useMinuteClock();
  const bodyRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const frame = useRef<RowFrame | null>(null);

  const rows = snapshot.rows;
  const count = snapshot.status === "ready" ? snapshot.total : 0;
  const virtual = useVirtualRows(bodyRef, probeRef, groupRef, count);
  const { scrollToIndex } = virtual;
  const scope = query.scope;

  const [behaviour] = useState(() => new ListBehaviour({ setSelection, setFocusId, setConfirming }));
  const { api, handlers } = behaviour;
  useLayoutEffect(() => {
    behaviour.update({
      rows,
      selection,
      focusId,
      presentation,
      scope,
      route,
      store,
      actions,
      scrollToIndex,
      conversationView,
    });
  });

  useLayoutEffect(() => {
    if (conversationView) forgetMessageRows();
  }, [conversationView]);
  useLayoutEffect(() => {
    if (conversationView) return;
    return holdMessageRows(route, rows, (count) => store.ensureLoaded(count));
  });

  useEffect(() => setActiveList(api), [api]);

  const listKey = formatRoute(withoutConversation(route));
  const [switched] = useState(() => shownList !== null && shownList !== listKey);
  const entered = useRef(!switched);
  useEffect(() => {
    shownList = listKey;
  }, [listKey]);
  useLayoutEffect(() => {
    if (entered.current || snapshot.status === "loading") return;
    entered.current = true;
    fadeIn(bodyRef.current, "--duration-fast");
  }, [snapshot.status]);

  useLayoutEffect(() => {
    const prev = frame.current;
    const ready = snapshot.status === "ready";
    const next: RowFrame = {
      store,
      rows,
      ids: prev && prev.rows === rows ? prev.ids : rows.map((r) => r.id),
      ready,
      start: virtual.start,
      scrollTop: bodyRef.current?.scrollTop ?? 0,
      places: ready ? placesOf(groupRef.current, virtual.startOffset) : new Map(),
    };
    frame.current = next;
    if (prev && !behaviour.refreshing) moveRows(prev, next, ghostRef.current);
  });

  const gestureLayer = useListGestures({
    bodyRef,
    rows,
    context: presentation,
    isUnread: (row) => isUnread(row, scope),
    act: (row, action) =>
      action === "archive"
        ? handlers.onArchive(row)
        : action === "delete"
          ? handlers.onDelete(row)
          : handlers.onToggleRead(row),
    refresh: () => api.refresh(),
  });

  useEffect(() => {
    if (snapshot.status !== "ready" || snapshot.complete) return;
    if (virtual.end > rows.length - LOAD_AHEAD) store.ensureLoaded(virtual.end + LOAD_AHEAD);
  }, [virtual.end, rows.length, snapshot.status, snapshot.complete, store]);

  useEffect(() => {
    if (snapshot.status !== "ready") return;
    const id = takeReturnFocus(rows);
    if (id) api.focusRow(id);
  });

  useEffect(() => {
    if (!behaviour.focusRequested || focusId === null) return;
    const el = [...(gridRef.current?.querySelectorAll<HTMLElement>("[data-row-id]") ?? [])].find(
      (r) => r.dataset["rowId"] === focusId,
    );
    if (!el) return;
    behaviour.focusDone();
    el.focus({ preventScroll: true });
  });

  const selectedRows = useMemo(
    () => (selection.all ? rows : rows.filter((r) => selection.ids.has(r.id))),
    [rows, selection],
  );
  const selectedIds = useMemo(() => new Set(selectedRows.map((r) => r.id)), [selectedRows]);
  const selectedCount = selection.all ? snapshot.total : selectedRows.length;
  const allLoadedSelected = rows.length > 0 && selectedRows.length === rows.length;

  const chipLabels = useMemo<ChipLabel[]>(
    () => labels.labels.map((l) => ({ id: l.id, title: l.system ? l.title : l.path, system: l.system })),
    [labels.labels],
  );
  const context = useMemo<RowContext>(
    () => ({
      scope,
      me: username,
      senderMode: presentation.senderMode,
      ...(query.matches ? { matches: query.matches } : {}),
      labels: chipLabels,
      currentLabelId: presentation.currentLabelId,
      now,
      canArchive: presentation.canArchive,
      deleteForever: presentation.deleteForever,
      ...(props.renderSubject ? { renderSubject: props.renderSubject } : {}),
    }),
    [scope, username, presentation, query.matches, chipLabels, now, props.renderSubject],
  );

  const openRowId = useMemo(() => {
    const open = route.conversationId;
    if (!open) return null;
    const message = !conversationView && route.messageId ? rows.find((r) => r.id === route.messageId) : undefined;
    return (message ?? rows.find((r) => r.conversationId === open))?.id ?? null;
  }, [route.conversationId, route.messageId, conversationView, rows]);

  const focusIndex = focusId === null ? -1 : rows.findIndex((r) => r.id === focusId);
  const tabStop =
    focusIndex >= virtual.start && focusIndex < Math.min(virtual.end, rows.length)
      ? focusIndex
      : Math.min(virtual.start, rows.length - 1);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).getAttribute("role") !== "row" || event.altKey || event.ctrlKey || event.metaKey)
      return;
    switch (event.key) {
      case "ArrowDown":
        api.moveFocus(1);
        break;
      case "ArrowUp":
        api.moveFocus(-1);
        break;
      case "Home":
        if (rows[0]) api.focusRow(rows[0].id);
        break;
      case "End": {
        const last = rows[rows.length - 1];
        if (last) api.focusRow(last.id);
        break;
      }
      case "Enter":
        api.open();
        break;
      case " ":
        api.toggleSelect();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const total = snapshot.total.toLocaleString();
  const allLabel = props.allLabel ?? `in ${title}`;
  const paging =
    count > 0
      ? `${(virtual.first + 1).toLocaleString()}–${Math.min(Math.max(virtual.last, virtual.first + 1), count).toLocaleString()} of ${count.toLocaleString()}`
      : "";
  const noun = rowNoun(conversationView);
  const things = nounFor(2, noun);
  const announcement =
    selectedCount > 0 ? `${selectedCount.toLocaleString()} ${nounFor(selectedCount, noun)} selected` : "";

  let body: ReactNode;
  if (snapshot.status === "loading") {
    body = <ListSkeleton label={`Loading ${things}`} />;
  } else if (snapshot.status === "error") {
    body =
      snapshot.error instanceof JmapNetworkError ? (
        <ConnectionLost onRetry={() => store.retry()} />
      ) : (
        <ConnectionLost title={`Your ${things} didn't load`} onRetry={() => store.retry()}>
          <p>Something went wrong on the way. Try again in a moment.</p>
        </ConnectionLost>
      );
  } else if (count === 0) {
    body = <EmptyState title={emptyMessage} />;
  } else {
    const items: ReactNode[] = [];
    for (let i = virtual.start; i < virtual.end; i++) {
      const row = rows[i];
      items.push(
        row ? (
          <ConversationRowView
            key={row.id}
            row={row}
            index={i}
            selected={selectedIds.has(row.id)}
            open={row.id === openRowId}
            tabbable={i === tabStop}
            context={context}
            handlers={handlers}
          />
        ) : (
          <PlaceholderRow key={`placeholder-${i}`} index={i} />
        ),
      );
    }
    body = (
      <div
        ref={gridRef}
        role="grid"
        aria-label={`${capitalised(things)} ${allLabel}`}
        aria-rowcount={count}
        aria-multiselectable="true"

        onKeyDown={onKeyDown}
      >
        <div
          role="presentation"
          className="relative max-sm:mb-[calc(var(--bottombar-height)+3.5rem+2rem+env(safe-area-inset-bottom,0px))]"
          style={{ height: virtual.totalHeight }}
        >
          <div
            ref={groupRef}
            role="rowgroup"
            className="absolute inset-x-0 top-0"
            style={{ transform: `translateY(${virtual.startOffset}px)` }}
          >
            {items}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="@container/list flex h-full min-h-0 flex-col" aria-labelledby="list-heading">
      <h1 id="list-heading" className="sr-only">
        {props.heading ?? title}
      </h1>
      <Toolbar
        presentation={presentation}
        selectedCount={selectedCount}
        allLoadedSelected={allLoadedSelected || selection.all}
        someUnread={selectedRows.some((r) => isUnread(r, scope))}
        someRead={selectedRows.some((r) => !isUnread(r, scope))}
        someStarred={selectedRows.some((r) => isStarred(r, scope))}
        someUnstarred={selection.all || selectedRows.some((r) => !isStarred(r, scope))}
        someImportant={selectedRows.some((r) => isImportant(r, scope))}
        someNotImportant={selection.all || selectedRows.some((r) => !isImportant(r, scope))}
        someSnoozed={selectedRows.some((r) => snoozedUntil(r.messages) !== null)}
        paging={paging}
        heading={props.heading ?? title}
        conversationIds={selectedRows.map((r) => r.id)}
        emailIds={selectedRows.flatMap((r) => shownMessages(r, scope).map((m) => m.id))}
        labelRoute={props.labelRoute}
        onSelect={(kind) => api.select(kind)}
        onToggleAll={() => api.toggleAll()}
        onRefresh={() => void api.refresh()}
        onArchive={() => void api.archive()}
        onSpam={() => void api.reportSpam()}
        onDelete={() => void api.trash()}
        onRead={(read) => void api.setRead(read)}
        onStar={(on) => void api.setStar(on)}
        onImportant={(on) => void api.setImportant(on)}
        onSnooze={(at) => void api.snooze(at)}
        onUnsnooze={() => void api.unsnooze()}
        onLabelsDone={() => {}}
        onMoveDone={() => api.select("none")}
      />
      {selection.all ? (
        <div className="flex flex-none flex-wrap items-center justify-center gap-x-2 border-b border-border bg-surface-sunken px-4 py-1 text-md text-text">
          <span>
            All {total} {things} {allLabel} are selected.
          </span>
          <Button
            variant="quiet"
            type="button"
            className="min-h-8 px-2 font-semibold"
            onClick={() => api.select("none")}
          >
            Clear selection
          </Button>
        </div>
      ) : allLoadedSelected && snapshot.total > rows.length ? (
        <div className="flex flex-none flex-wrap items-center justify-center gap-x-2 border-b border-border bg-surface-sunken px-4 py-1 text-md text-text">
          <span>
            All {rows.length.toLocaleString()} {things} shown are selected.
          </span>
          <Button
            variant="quiet"
            type="button"
            className="min-h-8 px-2 font-semibold"
            onClick={() => api.selectAllMatching()}
          >
            Select all {total} {things} {allLabel}
          </Button>
        </div>
      ) : null}
      <div
        ref={bodyRef}
        data-testid="list-body"
        className="relative min-h-0 flex-[1_1_auto] overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        <div
          ref={probeRef}
          className="pointer-events-none invisible absolute top-0 left-0 h-(--row-height) w-px"
          aria-hidden="true"
        />
        {gestureLayer}
        <div ref={ghostRef} className="pointer-events-none absolute inset-x-0 top-0" aria-hidden="true" />
        {body}
      </div>
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
      {shownConfirming ? (
        <ConfirmDialog
          open={confirming !== null}
          title="Delete forever?"
          body={`${shownConfirming.length === 1 ? `This ${noun}` : `These ${shownConfirming.length.toLocaleString()} ${things}`} will be deleted forever. This can't be undone.`}
          confirmLabel="Delete forever"
          onConfirm={() => void api.confirmDelete(shownConfirming)}
          onCancel={() => setConfirming(null)}
        />
      ) : null}
    </section>
  );
}
