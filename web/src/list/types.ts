import type { EmailComparator, EmailFilter, Id, SearchSnippet } from "@postern/jmap";
import type { Conversation, ConversationMessage, ConversationScope } from "../actions/conversation";
import type { SenderMode } from "./format";

export type RowMessage = ConversationMessage;

export interface ConversationRow extends Conversation<RowMessage> {
  id: Id;
  conversationId: Id;
  emailId: Id;
  subject: string;
  preview: string;
  receivedAt: string;
  hasAttachment: boolean;
  messages: readonly RowMessage[];
  snippet?: SearchSnippet;
}

export interface ListQuery {
  filter: EmailFilter | null;
  sort?: EmailComparator[];
  scope: ConversationScope;
  matches?: (message: RowMessage) => boolean;
  searchSnippets?: boolean;
}

export interface ListSnapshot {
  status: "loading" | "ready" | "error";
  error: unknown;
  rows: readonly ConversationRow[];
  total: number;
  complete: boolean;
}

export interface ListPresentation {
  currentLabelId: Id | undefined;
  senderMode: SenderMode;
  canArchive: boolean;
  deleteForever: boolean;
  notSpam: boolean;
}
