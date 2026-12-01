import { useMemo } from "react";
import type { MailboxRoles } from "../actions/conversation";
import { rowNoun } from "../actions/copy";
import { rolesFrom } from "../actions/useMailActions";
import type { ResolvedLabel } from "../labels/labelsStore";
import { useLabels } from "../labels/useLabels";
import { usePrefs } from "../prefs/usePrefs";
import type { LabelRoute } from "../shell/router";
import { EmptyState, emptyLabelMessage } from "../shell/states";
import { ConversationList } from "./ConversationList";
import { labelListView } from "./view";

export interface ListRouteProps {
  route: LabelRoute;
  label: ResolvedLabel;
}

export function ListRoute({ route, label }: ListRouteProps) {
  const labels = useLabels();
  const rolesKey = JSON.stringify(rolesFrom(labels.store));
  const roles = useMemo(() => JSON.parse(rolesKey) as MailboxRoles, [rolesKey]);
  const view = useMemo(
    () => labelListView({ view: label.view, mailboxId: label.mailboxId }, roles),
    [label.view, label.mailboxId, roles],
  );
  const noun = rowNoun(usePrefs().prefs.conversationView);
  const emptyMessage = label.view === "starred" ? `No starred ${noun}s` : emptyLabelMessage(label.title, noun);

  const countable = label.view !== "all" && label.view !== "starred";
  if (!view || (countable && label.label?.totalThreads === 0)) {
    return (
      <section className="@container/list flex h-full min-h-0 flex-col" aria-labelledby="list-heading">
        <h1 id="list-heading" className="sr-only">
          {label.title}
        </h1>
        <EmptyState title={emptyMessage} />
      </section>
    );
  }

  return (
    <ConversationList
      query={view.query}
      presentation={view.presentation}
      title={label.title}
      route={route}
      labelRoute={route}
      emptyMessage={emptyMessage}
    />
  );
}
