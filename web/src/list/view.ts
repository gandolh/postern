import type { EmailFilter, EmailFilterCondition, Id } from "@postern/jmap";
import { FLAGGED, type ConversationScope, type MailboxRoles } from "../actions/conversation";
import { WOKEN } from "../snooze/keyword";
import type { ResolvedLabel } from "../labels/labelsStore";
import type { ListPresentation, ListQuery, RowMessage } from "./types";

const SCHEDULED = "$scheduled";

export interface LabelListView {
  query: ListQuery;
  presentation: ListPresentation;
}

const outside = (roles: MailboxRoles): Id[] => [roles.junk, roles.trash].filter((id): id is Id => id !== undefined);

function inSome(message: RowMessage, ids: readonly Id[]): boolean {
  return Object.keys(message.mailboxIds).some((id) => !ids.includes(id));
}

export function labelListView(
  label: Pick<ResolvedLabel, "view" | "mailboxId">,
  roles: MailboxRoles,
): LabelListView | null {
  const view = label.view;
  const scope: ConversationScope = { kind: view === "trash" ? "trash" : view === "spam" ? "spam" : "normal", roles };
  const presentation: ListPresentation = {
    currentLabelId: label.mailboxId,
    senderMode: view === "sent" || view === "drafts" ? "to" : "from",
    canArchive: view !== "trash" && view !== "spam" && view !== "snoozed",
    deleteForever: view === "trash" || view === "spam",
    notSpam: view === "spam",
  };

  if (view === "starred" || view === "all") {
    const others = outside(roles);
    const notJunkOrTrash: EmailFilterCondition | null = others.length ? { inMailboxOtherThan: others } : null;
    if (view === "starred") {
      const starred: EmailFilterCondition = { hasKeyword: FLAGGED };
      const filter: EmailFilter = notJunkOrTrash ? { operator: "AND", conditions: [starred, notJunkOrTrash] } : starred;
      return {
        query: { filter, scope, matches: (m) => m.keywords[FLAGGED] === true && inSome(m, others) },
        presentation: { ...presentation, currentLabelId: undefined },
      };
    }
    return {
      query: { filter: notJunkOrTrash, scope, matches: (m) => inSome(m, others) },
      presentation,
    };
  }

  const mailboxId = label.mailboxId;
  if (mailboxId === undefined) return null;
  if (view === "inbox") {
    return {
      query: {
        filter: { inMailbox: mailboxId },
        sort: [
          { property: "hasKeyword", keyword: WOKEN, isAscending: false },
          { property: "receivedAt", isAscending: false },
        ],
        scope,
        matches: (m) => m.mailboxIds[mailboxId] === true,
      },
      presentation,
    };
  }
  if (view === "drafts") {
    return {
      query: {
        filter: { operator: "AND", conditions: [{ inMailbox: mailboxId }, { notKeyword: SCHEDULED }] },
        scope,
        matches: (m) => m.mailboxIds[mailboxId] === true && m.keywords[SCHEDULED] !== true,
      },
      presentation,
    };
  }
  return {
    query: { filter: { inMailbox: mailboxId }, scope, matches: (m) => m.mailboxIds[mailboxId] === true },
    presentation,
  };
}
