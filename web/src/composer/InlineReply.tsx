import type { Id } from "@postern/jmap";
import { FilePen } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { InlineReplyContext } from "../conversation/inlineReply";
import { useComposerStore } from "./compose";
import { ComposeForm } from "./ComposeForm";
import { COMPOSER_ATTR } from "./shortcuts";
import { Button } from "../components/ui/Button";

function InlineFrame({ label, composeKey, children }: { label: string; composeKey: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(typeof document === "undefined" ? null : document.activeElement);
  useLayoutEffect(() => {
    const from = opener.current;
    return () => {
      const active = document.activeElement;
      if (
        from instanceof HTMLElement &&
        from.isConnected &&
        (active === document.body || active === null || !active.isConnected)
      )
        from.focus();
    };
  }, []);
  return (
    <section
      ref={ref}
      className="mt-4 rounded-lg border border-border bg-surface shadow-md"
      aria-label={label}
      {...{ [COMPOSER_ATTR]: composeKey }}
    >
      {children}
    </section>
  );
}

export function InlineReplySlot({ context }: { context: InlineReplyContext }) {
  const store = useComposerStore();
  const sessions = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const state = sessions.find((s) => s.placement === "inline" && s.threadId === context.threadId && !s.sending);
  const busy = sessions.some((s) => s.threadId === context.threadId && s.placement === "inline");
  const [offered, setOffered] = useState<{ threadId: Id; draftId: Id } | null>(null);
  const messageKey = context.messageIds.join(",");
  const cardIds = new Set(context.messageIds);
  const shownAsCard = state
    ? (store
        .get(state.key)
        ?.draftIds()
        .some((id) => cardIds.has(id)) ?? false)
    : false;

  useEffect(() => {
    if (state && shownAsCard) store.setPlacement(state.key, "docked");
  }, [store, state, shownAsCard]);

  useEffect(() => {
    if (busy) return;
    const ac = new AbortController();
    const onCards = new Set(messageKey ? messageKey.split(",") : []);
    store
      .threadDrafts(context.threadId, ac.signal)
      .then(({ messages }) => {
        if (ac.signal.aborted) return;
        const free = messages.filter(
          (m) => m.draft && !onCards.has(m.id) && !store.isGone(m.id) && !store.forDraft(m.id),
        );
        const fresh = free.filter((m) => !store.wasClosed(m.id));
        const newest = fresh[fresh.length - 1];
        if (newest) {
          store.open({ draftId: newest.id, threadId: context.threadId, display: "inline" });
          return;
        }
        const closed = free[free.length - 1];
        setOffered(closed ? { threadId: context.threadId, draftId: closed.id } : null);
      })
      .catch(() => {});
    return () => ac.abort();
  }, [store, context.threadId, messageKey, busy]);

  if (state && !shownAsCard) {
    const session = store.get(state.key);
    if (!session) return null;
    return (
      <InlineFrame label={state.mode === "forward" ? "Forward" : "Reply"} composeKey={state.key}>
        <ComposeForm
          session={session}
          state={state}
          variant="inline"
          onPopOut={() => store.setPlacement(state.key, "docked")}
        />
      </InlineFrame>
    );
  }
  if (offered && offered.threadId === context.threadId && !busy && !cardIds.has(offered.draftId)) {
    return (
      <Button
        type="button"
        className="mt-4 [--icon-size:1.125rem]"
        onClick={() => store.open({ draftId: offered.draftId, threadId: context.threadId, display: "inline" })}
      >
        <FilePen aria-hidden="true" /> Continue the draft
      </Button>
    );
  }
  return null;
}
