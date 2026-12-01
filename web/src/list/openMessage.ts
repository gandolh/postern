import type { Id } from "@postern/jmap";
import { formatRoute, navigate, withConversation, withoutConversation, type MailRoute } from "../shell/router";
import { rememberOpened } from "./returnFocus";
import type { ConversationRow } from "./types";

export type MessageRowRef = Pick<ConversationRow, "id" | "conversationId" | "emailId">;

const LOAD_AHEAD = 10;

interface Held {
  list: string;
  rows: readonly MessageRowRef[];
  loadMore: ((count: number) => void) | null;
}

let held: Held | null = null;

export function messageRowRoute<R extends MailRoute>(route: R, row: MessageRowRef): R {
  return withConversation(route, row.conversationId, row.emailId);
}

export function holdMessageRows(
  route: MailRoute,
  rows: readonly MessageRowRef[],
  loadMore: (count: number) => void,
): () => void {
  const mine: Held = { list: formatRoute(withoutConversation(route)), rows, loadMore };
  held = mine;
  return () => {
    if (held === mine) held = { ...mine, loadMore: null };
  };
}

export function forgetMessageRows(): void {
  held = null;
}

export function openNeighbourRow(route: MailRoute, delta: 1 | -1): boolean {
  const messageId = route.messageId;
  if (!held || !messageId || held.list !== formatRoute(withoutConversation(route))) return false;
  const at = held.rows.findIndex((r) => r.id === messageId);
  if (at < 0) return false;
  const index = at + delta;
  if (delta > 0 && index >= held.rows.length - LOAD_AHEAD) held.loadMore?.(index + LOAD_AHEAD * 2);
  const next = held.rows[index];
  if (!next) return false;
  rememberOpened(next.id, index);
  navigate(messageRowRoute(route, next));
  return true;
}

export function heldMessageRows(): readonly Id[] | null {
  return held ? held.rows.map((r) => r.id) : null;
}
