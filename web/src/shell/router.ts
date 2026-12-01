import { useSyncExternalStore } from "react";

export type SystemView = "inbox" | "starred" | "snoozed" | "sent" | "drafts" | "spam" | "trash" | "all";

export const SYSTEM_VIEWS: readonly SystemView[] = [
  "inbox",
  "starred",
  "snoozed",
  "sent",
  "drafts",
  "spam",
  "trash",
  "all",
];

export interface SystemLabelRoute {
  kind: "system";
  view: SystemView;
  conversationId?: string;
  messageId?: string;
}

export interface UserLabelRoute {
  kind: "label";
  labelId: string;
  conversationId?: string;
  messageId?: string;
}

export type LabelRoute = SystemLabelRoute | UserLabelRoute;

export interface SearchResultsRoute {
  kind: "search";
  query: string;
  conversationId?: string;
  messageId?: string;
}

export type MailRoute = LabelRoute | SearchResultsRoute;

export interface SettingsRoute {
  kind: "settings";
  section: string;
}

export interface ContactsRoute {
  kind: "contacts";
}

export interface ScheduledRoute {
  kind: "scheduled";
}

export type Route = MailRoute | SettingsRoute | ContactsRoute | ScheduledRoute;

export const INBOX: SystemLabelRoute = Object.freeze({ kind: "system", view: "inbox" });
export const DEFAULT_SETTINGS_SECTION = "general";

const IS_SYSTEM_VIEW = new Set<string>(SYSTEM_VIEWS);

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function encode(segment: string): string {
  return encodeURIComponent(segment);
}

type Opened = { ok: true; id?: string; messageId?: string } | { ok: false };

function conversationFrom(segments: readonly string[]): Opened {
  if (segments.length === 0) return { ok: true };
  if (segments.length > 2) return { ok: false };
  const id = decode(segments[0] ?? "");
  if (!id) return { ok: false };
  if (segments.length === 1) return { ok: true, id };
  const messageId = decode(segments[1] ?? "");
  return messageId ? { ok: true, id, messageId } : { ok: false };
}

function withOpened<R extends MailRoute>(route: R, opened: Opened): R {
  if (opened.ok && opened.id) route.conversationId = opened.id;
  if (opened.ok && opened.messageId) route.messageId = opened.messageId;
  return route;
}

export function parseRoute(hash: string): Route {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const segments = raw.split("/");
  const head = segments[0] ?? "";
  const rest = segments.slice(1);

  if (IS_SYSTEM_VIEW.has(head)) {
    const conversation = conversationFrom(rest);
    if (!conversation.ok) return INBOX;
    return withOpened<SystemLabelRoute>({ kind: "system", view: head as SystemView }, conversation);
  }

  switch (head) {
    case "label": {
      const labelId = rest[0] ? decode(rest[0]) : null;
      if (!labelId) return INBOX;
      const conversation = conversationFrom(rest.slice(1));
      if (!conversation.ok) return INBOX;
      return withOpened<UserLabelRoute>({ kind: "label", labelId }, conversation);
    }
    case "search": {
      const query = rest[0] ? decode(rest[0]) : null;
      if (!query || !query.trim()) return INBOX;
      const conversation = conversationFrom(rest.slice(1));
      if (!conversation.ok) return INBOX;
      return withOpened<SearchResultsRoute>({ kind: "search", query }, conversation);
    }
    case "settings": {
      if (rest.length > 1) return INBOX;
      const section = rest[0] ? decode(rest[0]) : DEFAULT_SETTINGS_SECTION;
      return section ? { kind: "settings", section } : INBOX;
    }
    case "contacts":
      return rest.length === 0 ? { kind: "contacts" } : INBOX;
    case "scheduled":
      return rest.length === 0 ? { kind: "scheduled" } : INBOX;
    default:
      return INBOX;
  }
}

export function formatRoute(route: Route): string {
  let path: string;
  switch (route.kind) {
    case "system":
      path = route.view;
      break;
    case "label":
      path = `label/${encode(route.labelId)}`;
      break;
    case "search":
      path = `search/${encode(route.query)}`;
      break;
    case "settings":
      return `#settings/${encode(route.section || DEFAULT_SETTINGS_SECTION)}`;
    case "contacts":
      return "#contacts";
    case "scheduled":
      return "#scheduled";
  }
  if (!route.conversationId) return `#${path}`;
  const conversation = `#${path}/${encode(route.conversationId)}`;
  return route.messageId ? `${conversation}/${encode(route.messageId)}` : conversation;
}

export const routeHref = formatRoute;

export function isCanonicalHash(hash: string): boolean {
  const withHash = hash.startsWith("#") ? hash : `#${hash}`;
  return formatRoute(parseRoute(withHash)) === withHash;
}

export function isMailRoute(route: Route): route is MailRoute {
  return route.kind === "system" || route.kind === "label" || route.kind === "search";
}

export function withConversation<R extends MailRoute>(route: R, conversationId: string, messageId?: string): R {
  const { messageId: _drop, ...list } = route;
  return (messageId ? { ...list, conversationId, messageId } : { ...list, conversationId }) as R;
}

export function withoutConversation<R extends MailRoute>(route: R): R {
  const { conversationId: _drop, messageId: _message, ...list } = route;
  return list as R;
}

export function sameList(a: Route, b: Route): boolean {
  if (!isMailRoute(a) || !isMailRoute(b)) return false;
  return formatRoute(withoutConversation(a)) === formatRoute(withoutConversation(b));
}

let cachedHash: string | null = null;
let cachedRoute: Route = INBOX;

function currentHash(): string {
  return typeof window === "undefined" ? "" : window.location.hash;
}

export function getRoute(): Route {
  const hash = currentHash();
  if (hash !== cachedHash) {
    cachedHash = hash;
    cachedRoute = parseRoute(hash);
  }
  return cachedRoute;
}

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

export function subscribeRoute(listener: () => void): () => void {
  if (listeners.size === 0 && typeof window !== "undefined") {
    window.addEventListener("hashchange", notify);
    window.addEventListener("popstate", notify);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("hashchange", notify);
      window.removeEventListener("popstate", notify);
    }
  };
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribeRoute, getRoute, () => INBOX);
}

export interface NavigateOptions {
  replace?: boolean;
}

export function navigate(route: Route, options: NavigateOptions = {}): void {
  const hash = formatRoute(route);
  if (hash === currentHash()) return;
  if (options.replace) {
    window.history.replaceState(window.history.state, "", hash);
    notify();
  } else {
    window.location.hash = hash;
  }
}
