import type { Id } from "@postern/jmap";
import type { ConversationRow } from "./types";

export type SelectKind = "all" | "none" | "read" | "unread" | "starred" | "unstarred";

export interface ListController {
  readonly focusedId: Id | null;
  readonly selectedIds: ReadonlySet<Id>;
  readonly allSelected: boolean;
  readonly rows: readonly ConversationRow[];

  focusRow(id: Id): void;
  moveFocus(delta: number): void;
  toggleSelect(id?: Id): void;
  select(kind: SelectKind): void;
  open(id?: Id): void;

  targets(): Promise<ConversationRow[]>;
  archive(): Promise<void>;
  trash(): Promise<void>;
  reportSpam(): Promise<void>;
  toggleStar(): Promise<void>;
  markRead(): Promise<void>;
  markUnread(): Promise<void>;
  markImportant(): Promise<void>;
  markNotImportant(): Promise<void>;
  refresh(): Promise<void>;
  undoLast(): Promise<boolean>;
}
