import { withBlocked, withoutBlocked, type EmailAddress } from "@postern/jmap";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { isQuietError } from "../actions/runner";
import { runUndo, setUndo, type UndoEntry } from "../actions/undo";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useLastPresent } from "../components/ui/useLastPresent";
import { useToast } from "../components/ui/Toast";
import type { SaveOutcome } from "./filterScript";
import { useFilters } from "./store";

export const FILTERS_OFF_NOTE = "Filters are off while your vacation responder is on.";

export interface BlockSender {
  isBlocked(email: string): boolean;
  ask(sender: EmailAddress): void;
  unblock(email: string): Promise<void>;
  dialog: ReactNode;
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : "unknown error";
}

export function useBlockSender(): BlockSender {
  const filters = useFilters();
  const toast = useToast();
  const [asking, setAsking] = useState<EmailAddress | null>(null);
  const shownAsking = useLastPresent(asking);
  const blocked = filters.loaded?.set.blocked;
  const store = filters.store;

  const isBlocked = useCallback((email: string) => (blocked ?? []).includes(email.trim().toLowerCase()), [blocked]);

  const unblock = useCallback(
    async (email: string) => {
      const address = email.trim().toLowerCase();
      try {
        await store.save((set) => withoutBlocked(set, address));
        toast.show({ message: `${address} unblocked.` });
      } catch (e) {
        if (!isQuietError(e)) toast.show({ message: `Couldn't unblock ${address}: ${errorText(e)}`, duration: null });
      }
    },
    [store, toast],
  );

  const block = useCallback(
    async (sender: EmailAddress) => {
      const address = sender.email.trim().toLowerCase();
      let outcome: SaveOutcome;
      try {
        outcome = await store.save((set) => withBlocked(set, address));
      } catch (e) {
        if (!isQuietError(e)) toast.show({ message: `Couldn't block ${address}: ${errorText(e)}`, duration: null });
        return;
      }
      const entry: UndoEntry = { label: `${address} blocked.`, undo: () => unblock(address) };
      setUndo(entry);
      toast.show({
        message: `${address} blocked. New messages from them will go to Spam.${outcome.heldByVacation ? ` ${FILTERS_OFF_NOTE}` : ""}`,
        action: { label: "Undo", onClick: () => void runUndo(entry) },
      });
    },
    [store, toast, unblock],
  );

  const dialog = useMemo(() => {
    if (!shownAsking) return null;
    const who = shownAsking.name?.trim() || shownAsking.email;
    return (
      <ConfirmDialog
        open={asking !== null}
        title={`Block ${who}?`}
        body={`New messages from ${shownAsking.email} will go to Spam. You can unblock them in Settings, under Filters.`}
        confirmLabel="Block"
        onConfirm={() => {
          setAsking(null);
          void block(shownAsking);
        }}
        onCancel={() => setAsking(null)}
      />
    );
  }, [asking, shownAsking, block]);

  return { isBlocked, ask: setAsking, unblock, dialog };
}
