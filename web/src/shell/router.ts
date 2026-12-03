import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { canTransition, skipTransition, withTransition } from "../lib/motion";
import { getDisplaySettings } from "../theme";
import { PHONE_QUERY } from "./breakpoints";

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

export type RouteMotion = "open" | "back";

export function routeMotion(from: Route, to: Route): RouteMotion | null {
  if (!isMailRoute(from) || !isMailRoute(to) || !sameList(from, to)) return null;
  if (!from.conversationId && to.conversationId) return "open";
  if (from.conversationId && !to.conversationId) return "back";
  return null;
}

const SLIDE_ON_HISTORY = true;

let cachedHash: string | null = null;
let cachedRoute: Route = INBOX;
let held: Route | null = null;
let heading: string | null = null;
let shown: Route = INBOX;
let slides = 0;
let traversing = false;

function currentHash(): string {
  return typeof window === "undefined" ? "" : window.location.hash;
}

function locationRoute(): Route {
  const hash = currentHash();
  if (hash !== cachedHash) {
    cachedHash = hash;
    cachedRoute = parseRoute(hash);
  }
  return cachedRoute;
}

export function getRoute(): Route {
  return held ?? locationRoute();
}

const listeners = new Set<() => void>();

function notify(): void {
  shown = getRoute();
  for (const listener of [...listeners]) listener();
}

function sliding(): boolean {
  if (!canTransition()) return false;
  if (getDisplaySettings().readingPane === "none") return true;
  return window.matchMedia(PHONE_QUERY).matches;
}

function slide(motion: RouteMotion): void {
  const mine = ++slides;
  withTransition(() => {
    if (mine !== slides) return;
    held = null;
    heading = null;
    flushSync(notify);
  }, motion);
}

function show(motion: RouteMotion | null): void {
  if (motion && sliding()) {
    held ??= shown;
    heading = currentHash();
    slide(motion);
    return;
  }
  if (held) {
    slides++;
    skipTransition();
  }
  held = null;
  heading = null;
  notify();
}

function onLocation(event: Event): void {
  const history = traversing;
  traversing = false;
  if (currentHash() === heading) return;
  const uaSlid = (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true;
  const still = uaSlid || (history && !SLIDE_ON_HISTORY);
  show(still ? null : routeMotion(held ?? shown, locationRoute()));
}

function onNavigate(event: Event): void {
  traversing = (event as Event & { navigationType?: string }).navigationType === "traverse";
}

function navigation(): EventTarget | null {
  return (window as Window & { navigation?: EventTarget }).navigation ?? null;
}

export function subscribeRoute(listener: () => void): () => void {
  if (listeners.size === 0 && typeof window !== "undefined") {
    shown = getRoute();
    window.addEventListener("hashchange", onLocation);
    window.addEventListener("popstate", onLocation);
    navigation()?.addEventListener("navigate", onNavigate);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("hashchange", onLocation);
      window.removeEventListener("popstate", onLocation);
      navigation()?.removeEventListener("navigate", onNavigate);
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
    return;
  }
  const motion = routeMotion(held ?? shown, route);
  if (motion && sliding()) {
    held ??= shown;
    heading = hash;
    window.location.hash = hash;
    slide(motion);
  } else {
    window.location.hash = hash;
  }
}
