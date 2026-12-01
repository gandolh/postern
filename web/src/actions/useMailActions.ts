import { useMemo } from "react";
import { useJmap } from "../auth";
import type { LabelsStore } from "../labels/labelsStore";
import { useLabelsStore } from "../labels/useLabels";
import { getPrefs } from "../prefs/prefs";
import { useToast } from "../components/ui/Toast";
import { ensureSnoozedLabel } from "../snooze/label";
import { ensureAllMail } from "./allMail";
import { ROLE_NAMES, type MailboxRoles } from "./conversation";
import { rowNoun } from "./copy";
import { createMailActions, type MailActions } from "./runner";

export function rolesFrom(labels: Pick<LabelsStore, "mailboxIdForRole">): MailboxRoles {
  const roles: MailboxRoles = {};
  for (const role of ROLE_NAMES) {
    const id = labels.mailboxIdForRole(role);
    if (id !== undefined) roles[role] = id;
  }
  return roles;
}

export function useMailActions(): MailActions {
  const client = useJmap();
  const labels = useLabelsStore();
  const toast = useToast();
  return useMemo(
    () =>
      createMailActions({
        caller: client,
        roles: () => rolesFrom(labels),
        ensureAllMail: () => ensureAllMail(client, labels),
        ensureSnoozed: () => ensureSnoozedLabel(client, labels),
        snoozedId: () => labels.snoozedId(),
        syncLabels: () => void labels.sync(),
        toast,
        noun: () => rowNoun(getPrefs().conversationView),
      }),
    [client, labels, toast],
  );
}
