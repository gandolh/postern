import type {
  ChangesArgs,
  ChangesWithPropertiesResponse,
  Comparator,
  Filter,
  GetArgs,
  Id,
  QueryArgs,
  QueryChangesArgs,
  SetArgs,
  SetError,
  UTCDate,
} from "./core.js";

export type MailboxRole =
  | "inbox"
  | "archive"
  | "drafts"
  | "sent"
  | "junk"
  | "trash"
  | "important"
  | "all"
  | "flagged"
  | "subscribed"
  | (string & {});

export interface MailboxRights {
  mayReadItems: boolean;
  mayAddItems: boolean;
  mayRemoveItems: boolean;
  maySetSeen: boolean;
  maySetKeywords: boolean;
  mayCreateChild: boolean;
  mayRename: boolean;
  mayDelete: boolean;
  maySubmit: boolean;
  /** RFC 9670 sharing; Stalwart sends it. */
  mayShare?: boolean;
}

export interface Mailbox {
  id: Id;
  name: string;
  parentId: Id | null;
  role: MailboxRole | null;
  sortOrder: number;
  totalEmails: number;
  unreadEmails: number;
  totalThreads: number;
  unreadThreads: number;
  myRights: MailboxRights;
  isSubscribed: boolean;
}

export interface MailboxFilterCondition {
  parentId?: Id | null;
  name?: string;
  role?: MailboxRole | null;
  hasAnyRole?: boolean;
  isSubscribed?: boolean;
}

export type MailboxComparator = Comparator<"sortOrder" | "name">;

export type MailboxGetArgs = GetArgs<Mailbox>;
export type MailboxChangesArgs = ChangesArgs;
export type MailboxChangesResponse = ChangesWithPropertiesResponse;

export interface MailboxQueryArgs extends QueryArgs<MailboxFilterCondition, MailboxComparator> {
  sortAsTree?: boolean;
  filterAsTree?: boolean;
}

export type MailboxQueryChangesArgs = QueryChangesArgs<MailboxFilterCondition, MailboxComparator>;

export type MailboxCreate = Partial<Pick<Mailbox, "name" | "parentId" | "role" | "sortOrder" | "isSubscribed">>;

export interface MailboxSetArgs extends SetArgs<Mailbox, MailboxCreate> {
  onDestroyRemoveEmails?: boolean;
}

export interface Thread {
  id: Id;
  emailIds: Id[];
}

export type ThreadGetArgs = GetArgs<Thread>;

export interface EmailAddress {
  name: string | null;
  email: string;
}

export interface EmailAddressGroup {
  name: string | null;
  addresses: EmailAddress[];
}

export interface EmailHeader {
  name: string;
  value: string;
}

export interface EmailBodyPart {
  partId: string | null;
  blobId: Id | null;
  size: number;
  headers?: EmailHeader[];
  name: string | null;
  type: string;
  charset: string | null;
  disposition: string | null;
  cid: string | null;
  language?: string[] | null;
  location: string | null;
  subParts?: EmailBodyPart[] | null;
}

export interface EmailBodyValue {
  value: string;
  isEncodingProblem: boolean;
  isTruncated: boolean;
}

export type Keywords = Record<string, true>;

export interface Email {
  id: Id;
  blobId: Id;
  threadId: Id;
  mailboxIds: Record<Id, true>;
  keywords: Keywords;
  size: number;
  receivedAt: UTCDate;
  messageId: string[] | null;
  inReplyTo: string[] | null;
  references: string[] | null;
  sender: EmailAddress[] | null;
  from: EmailAddress[] | null;
  to: EmailAddress[] | null;
  cc: EmailAddress[] | null;
  bcc: EmailAddress[] | null;
  replyTo: EmailAddress[] | null;
  subject: string | null;
  sentAt: string | null;
  headers: EmailHeader[];
  bodyStructure: EmailBodyPart;
  bodyValues: Record<string, EmailBodyValue>;
  textBody: EmailBodyPart[];
  htmlBody: EmailBodyPart[];
  attachments: EmailBodyPart[];
  hasAttachment: boolean;
  preview: string;
}

export type EmailProperty = keyof Email | `header:${string}`;

export type EmailBodyPartProperty = keyof EmailBodyPart | `header:${string}`;

export interface EmailGetArgs {
  accountId: Id;
  ids?: Id[] | null;
  properties?: EmailProperty[] | null;
  bodyProperties?: EmailBodyPartProperty[];
  fetchTextBodyValues?: boolean;
  fetchHTMLBodyValues?: boolean;
  fetchAllBodyValues?: boolean;
  maxBodyValueBytes?: number;
}

export interface EmailFilterCondition {
  inMailbox?: Id;
  inMailboxOtherThan?: Id[];
  before?: UTCDate;
  after?: UTCDate;
  minSize?: number;
  maxSize?: number;
  allInThreadHaveKeyword?: string;
  someInThreadHaveKeyword?: string;
  noneInThreadHaveKeyword?: string;
  hasKeyword?: string;
  notKeyword?: string;
  hasAttachment?: boolean;
  text?: string;
  from?: string;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  body?: string;
  header?: [name: string] | [name: string, value: string];
}

export type EmailFilter = Filter<EmailFilterCondition>;

export interface EmailComparator extends Comparator<
  | "receivedAt"
  | "size"
  | "from"
  | "to"
  | "subject"
  | "sentAt"
  | "hasKeyword"
  | "allInThreadHaveKeyword"
  | "someInThreadHaveKeyword"
> {
  keyword?: string;
}

export interface EmailQueryArgs extends QueryArgs<EmailFilterCondition, EmailComparator> {
  collapseThreads?: boolean;
}

export interface EmailQueryChangesArgs extends QueryChangesArgs<EmailFilterCondition, EmailComparator> {
  collapseThreads?: boolean;
}

export type EmailChangesArgs = ChangesArgs;

export type EmailCreate = Partial<
  Pick<
    Email,
    | "mailboxIds"
    | "keywords"
    | "receivedAt"
    | "messageId"
    | "inReplyTo"
    | "references"
    | "sender"
    | "from"
    | "to"
    | "cc"
    | "bcc"
    | "replyTo"
    | "subject"
    | "sentAt"
    | "headers"
    | "textBody"
    | "htmlBody"
    | "attachments"
  >
> & {
  bodyStructure?: Partial<EmailBodyPart>;
  bodyValues?: Record<string, Partial<EmailBodyValue> & { value: string }>;
  [header: `header:${string}`]: unknown;
};

export type EmailSetArgs = SetArgs<Email, EmailCreate>;

export interface EmailImport {
  blobId: Id;
  mailboxIds: Record<Id, true>;
  keywords?: Keywords;
  receivedAt?: UTCDate;
}

export interface EmailImportArgs {
  accountId: Id;
  ifInState?: string | null;
  emails: Record<Id, EmailImport>;
}

export interface EmailImportResponse {
  accountId: Id;
  oldState: string | null;
  newState: string;
  created: Record<Id, Pick<Email, "id" | "blobId" | "threadId" | "size">> | null;
  notCreated: Record<Id, SetError> | null;
}

export interface SearchSnippet {
  emailId: Id;
  subject: string | null;
  preview: string | null;
}

export interface SearchSnippetGetArgs {
  accountId: Id;
  filter?: EmailFilter | null;
  emailIds: Id[];
}

export interface SearchSnippetGetResponse {
  accountId: Id;
  list: SearchSnippet[];
  notFound: Id[] | null;
}
