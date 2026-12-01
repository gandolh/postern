import type { Id, Identity, JmapClient } from "@postern/jmap";
import { publishMailChange, type MailChange } from "../actions/bus";
import { DRAFT } from "../actions/conversation";
import { isQuietError } from "../actions/runner";
import { clearUndo, runUndo, setUndo, type UndoEntry } from "../actions/undo";
import { inlineReplySlotId } from "../conversation/inlineReply";
import type { LabelsStore } from "../labels/labelsStore";
import { navigate, type Route } from "../shell/router";
import type { ToastApi } from "../components/ui/Toast";
import { destroyDrafts } from "../send/drafts";
import { explainSaveError, explainSendError } from "../send/errors";
import { Outbox } from "../send/outbox";
import {
  cancelScheduled,
  formatSendTime,
  maxDelayedSendMs,
  SCHEDULED,
  scheduleDraft,
  ScheduledSync,
} from "../send/schedule";
import { submitDraft, type Submitted } from "../send/submit";
import { getUndoSendDelay } from "../send/undoDelay";
import type { ComposeOptions } from "./compose";
import type { RecipientSource } from "./recipients";
import { ComposeSession, type ComposeSnapshot, type Placement, type SessionDeps } from "./session";

export interface ComposerDeps {
  client: JmapClient;
  username: string;
  labels: Pick<LabelsStore, "mailboxIdForRole" | "sync">;
  toast: Pick<ToastApi, "show">;
  recipients: RecipientSource;
  publish?: (change: MailChange) => void;
  navigate?: (route: Route) => void;
  defaultIdentityId?: () => Id | null;
  hasInlineSlot?: (threadId: Id) => boolean;
  viewportWidth?: () => number;
  session?: Partial<Pick<SessionDeps, "upload" | "unique" | "autosaveDelayMs">>;
}

export const DOCKED_WIDTH = 560;
export const MINIMISED_WIDTH = 276;

export interface ThreadDrafts {
  messages: { id: Id; draft: boolean; mailboxIds: Record<Id, true> }[];
}

export class ComposerStore {
  readonly outbox = new Outbox();
  readonly scheduled: ScheduledSync;
  readonly #deps: ComposerDeps;
  readonly #listeners = new Set<() => void>();
  readonly #unsubscribe = new Map<string, () => void>();
  #sessions: ComposeSession[] = [];
  #snapshot: readonly ComposeSnapshot[] = [];
  #identities: Promise<readonly Identity[]> | null = null;
  readonly #closed = new Set<Id>();
  readonly #gone = new Set<Id>();
  readonly #starting = new Set<Promise<void>>();
  readonly #undo = new Map<string, UndoEntry>();
  #disposed = false;
  #signingOut = false;

  constructor(deps: ComposerDeps) {
    this.#deps = deps;
    this.scheduled = new ScheduledSync(
      deps.client,
      () => ({ drafts: deps.labels.mailboxIdForRole("drafts"), sent: deps.labels.mailboxIdForRole("sent") }),
      () => this.#settled(),
    );
  }

  get canSchedule(): boolean {
    return maxDelayedSendMs(this.#deps.client) > 0;
  }

  get maxScheduleMs(): number {
    return maxDelayedSendMs(this.#deps.client);
  }

  getSnapshot = (): readonly ComposeSnapshot[] => this.#snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #emit(): void {
    this.#snapshot = this.#sessions.map((s) => s.state);
    for (const l of [...this.#listeners]) l();
  }

  get recipients(): RecipientSource {
    return this.#deps.recipients;
  }

  get client(): JmapClient {
    return this.#deps.client;
  }

  get(key: string): ComposeSession | undefined {
    return this.#sessions.find((s) => s.key === key);
  }

  forDraft(draftId: Id): ComposeSession | undefined {
    return this.#sessions.find((s) => s.draftIds().includes(draftId));
  }

  wasClosed(draftId: Id): boolean {
    return this.#closed.has(draftId) || this.#gone.has(draftId);
  }

  isGone(draftId: Id): boolean {
    return this.#gone.has(draftId);
  }

  identities(): Promise<readonly Identity[]> {
    if (!this.#identities) {
      const fallback: Identity[] = [
        {
          id: "",
          name: "",
          email: this.#deps.username,
          replyTo: null,
          bcc: null,
          textSignature: "",
          htmlSignature: "",
          mayDelete: false,
        },
      ];
      this.#identities = this.#deps.client.identity.get().then(
        (res) => (res.list.length ? res.list : fallback),
        () => {
          this.#identities = null;
          return fallback;
        },
      );
    }
    return this.#identities;
  }

  refreshIdentities(): void {
    this.#identities = null;
  }

  open(options: ComposeOptions = {}): ComposeSession {
    const mode = options.mode ?? "new";
    const held = options.draftId
      ? this.forDraft(options.draftId)
      : options.emailId
        ? this.forDraft(options.emailId)
        : undefined;
    if (held) {
      this.#reveal(held);
      return held;
    }
    if (mode !== "new" && options.threadId && !options.draftId) {
      const existing = this.#sessions.find(
        (s) =>
          s.state.threadId === options.threadId &&
          s.state.mode === mode &&
          s.state.sourceId === (options.emailId ?? null) &&
          !s.state.sending,
      );
      if (existing) {
        this.#reveal(existing);
        return existing;
      }
    }
    const placement = this.#placementFor(options);
    const session = new ComposeSession(this.#sessionDeps(), {
      mode,
      placement,
      sourceId: options.emailId ?? null,
      threadId: options.threadId ?? null,
      draftId: options.draftId ?? null,
    });
    this.#add(session);
    this.#fit(session);
    void session.load(options).then(() => {
      if (session.disposed) return;
      const needsTo = session.state.to.length === 0 && (mode === "new" || mode === "forward");
      session.requestFocus(needsTo ? "to" : "body");
    });
    return session;
  }

  #placementFor(options: ComposeOptions): Placement {
    if (options.display === "fullscreen") return "fullscreen";
    if (options.display === "docked") return "docked";
    const threadId = options.threadId;
    const inlineWanted = options.display === "inline" || ((options.mode ?? "new") !== "new" && !!threadId);
    if (
      inlineWanted &&
      threadId &&
      this.#hasInlineSlot(threadId) &&
      !this.#sessions.some((s) => s.state.placement === "inline" && s.state.threadId === threadId)
    )
      return "inline";
    return "docked";
  }

  #hasInlineSlot(threadId: Id): boolean {
    if (this.#deps.hasInlineSlot) return this.#deps.hasInlineSlot(threadId);
    return typeof document !== "undefined" && document.getElementById(inlineReplySlotId(threadId)) !== null;
  }

  #reveal(session: ComposeSession): void {
    if (session.state.sending) return;
    if (session.state.placement === "minimised") session.setPlacement("docked");
    if (session.state.placement === "inline" && session.state.threadId && !this.#hasInlineSlot(session.state.threadId))
      session.setPlacement("docked");
    this.#fit(session);
    session.requestFocus("body");
  }

  #fit(keep: ComposeSession): void {
    const width = this.#deps.viewportWidth?.() ?? (typeof window !== "undefined" ? window.innerWidth : 1600);
    const docked = this.#sessions.filter((s) => s.state.placement === "docked" && !s.state.sending);
    const minimised = this.#sessions.filter((s) => s.state.placement === "minimised" && !s.state.sending).length;
    const room = Math.max(1, Math.floor((width - 96 - minimised * MINIMISED_WIDTH) / DOCKED_WIDTH));
    const excess = docked.length - room;
    if (excess <= 0) return;
    for (const s of docked.filter((d) => d !== keep).slice(0, excess)) s.setPlacement("minimised");
  }

  setPlacement(key: string, placement: Placement): void {
    const session = this.get(key);
    if (!session) return;
    const before = session.state.placement;
    session.setPlacement(placement);
    if (placement === "docked") this.#fit(session);
    if (placement !== "minimised" && before !== placement) session.requestFocus("body");
  }

  #sessionDeps(): SessionDeps {
    return {
      client: this.#deps.client,
      username: this.#deps.username,
      identities: () => this.identities(),
      draftsMailboxId: () => this.#deps.labels.mailboxIdForRole("drafts"),
      onFirstSave: () => void this.#deps.labels.sync(),
      onUploadsSettled: (session) => {
        if (!session.state.closing) return;
        const failed = [...session.state.files, ...session.state.inline].find((f) => f.status === "error");
        if (failed) {
          session.setClosing(false);
          session.setSendError(
            `“${failed.name}” didn't upload, so the draft was not closed. Remove it or attach it again.`,
          );
          return;
        }
        void this.close(session.key);
      },
      defaultIdentityId: () => this.#deps.defaultIdentityId?.() ?? null,
      claimDraft: (session, draftId) => {
        const other = this.#sessions.find((s) => s !== session && s.draftIds().includes(draftId));
        if (!other) return true;
        this.#remove(session);
        session.dispose();
        this.#reveal(other);
        return false;
      },
      ...this.#deps.session,
    };
  }

  #add(session: ComposeSession): void {
    this.#sessions = [...this.#sessions, session];
    this.#unsubscribe.set(
      session.key,
      session.subscribe(() => this.#emit()),
    );
    this.#emit();
  }

  #remove(session: ComposeSession): void {
    this.#unsubscribe.get(session.key)?.();
    this.#unsubscribe.delete(session.key);
    this.#sessions = this.#sessions.filter((s) => s !== session);
    this.#emit();
  }

  #settled(): void {
    (this.#deps.publish ?? publishMailChange)({ kind: "settled" });
    void this.#deps.labels.sync();
  }

  async close(key: string): Promise<void> {
    const session = this.get(key);
    if (!session || session.state.sending) return;
    if (session.uploading()) {
      session.setClosing(true);
      return;
    }
    session.captureBody();
    this.#remove(session);
    if (session.isEmpty() || session.state.status !== "ready") {
      session.dispose();
      return;
    }
    try {
      await session.flush();
    } catch (err) {
      if (session.disposed || this.#disposed) return;
      session.setPlacement("minimised");
      this.#add(session);
      if (!isQuietError(err))
        this.#deps.toast.show({ message: explainSaveError(err) || "Couldn't save the draft.", duration: null });
      return;
    }
    for (const id of session.draftIds()) this.#closed.add(id);
    session.dispose();
    this.#settled();
  }

  async discard(key: string): Promise<void> {
    const session = this.get(key);
    if (!session || session.state.sending || this.outbox.has(key)) return;
    this.#remove(session);
    const ids = session.draftIds();
    for (const id of ids) this.#gone.add(id);
    session.dispose();
    if (ids.length === 0) {
      this.#deps.toast.show({ message: "Draft discarded." });
      return;
    }
    try {
      await destroyDrafts(this.#deps.client, ids);
      this.#deps.toast.show({ message: "Draft discarded." });
      this.#settled();
    } catch (err) {
      if (isQuietError(err)) return;
      this.#deps.toast.show({ message: "Couldn't discard the draft. It's still in Drafts.", duration: null });
    }
  }

  async send(key: string): Promise<void> {
    const run = this.#send(key);
    this.#starting.add(run);
    try {
      await run;
    } finally {
      this.#starting.delete(run);
    }
  }

  async #send(key: string): Promise<void> {
    const session = this.get(key);
    if (!session || session.state.sending || this.outbox.has(key)) return;
    session.setSendError(null);
    session.captureBody();
    session.setSending(true);
    try {
      await session.flushForSend();
    } catch (err) {
      session.setSending(false);
      session.setSendError(`The draft couldn't be saved, so it wasn't sent. ${explainSaveError(err)}`.trim());
      return;
    }
    const identity = session.identity;
    const emailId = session.draftId;
    if (!identity?.id || !emailId) {
      session.setSending(false);
      session.setSendError("No From address to send as. Reload Postern and try again.");
      return;
    }
    const delay = getUndoSendDelay();
    const recipients = session.content();
    this.outbox.hold<Submitted>({
      key,
      label: session.state.subject,
      delayMs: delay,
      send: () =>
        submitDraft(this.#deps.client, {
          emailId,
          identityId: identity.id,
          draftsMailboxId: this.#deps.labels.mailboxIdForRole("drafts"),
          sentMailboxId: this.#deps.labels.mailboxIdForRole("sent"),
        }),
      onSend: () => this.#dropUndo(key),
      onSent: () => {
        const threadId = session.state.threadId;
        this.#remove(session);
        session.dispose();
        if (recipients) this.#deps.recipients.remember([...recipients.to, ...recipients.cc, ...recipients.bcc]);
        if (this.#signingOut) return;
        this.#settled();
        this.#deps.toast.show({
          message: "Message sent.",
          action: threadId
            ? {
                label: "View message",
                onClick: () =>
                  (this.#deps.navigate ?? navigate)({ kind: "system", view: "sent", conversationId: threadId }),
              }
            : undefined,
        });
      },
      onFailed: (err) => {
        if (session.disposed || this.#disposed || this.#signingOut) return;
        session.setSending(false);
        session.setSendError(explainSendError(err));
        if (
          session.state.placement === "inline" &&
          session.state.threadId &&
          !this.#hasInlineSlot(session.state.threadId)
        )
          session.setPlacement("docked");
        if (session.state.placement === "minimised") session.setPlacement("docked");
        session.requestFocus("window");
        if (!isQuietError(err))
          this.#deps.toast.show({ message: "Couldn't send the message. It's saved in Drafts.", duration: null });
      },
    });
    if (delay > 0) {
      const entry: UndoEntry = {
        label: "Message sent.",
        undo: async () => {
          this.undoSend(key);
        },
      };
      this.#undo.set(key, entry);
      setUndo(entry);
      this.#deps.toast.show({
        message: "Message sent.",
        action: { label: "Undo", onClick: () => void runUndo(entry) },
        duration: null,
      });
    } else {
      this.#deps.toast.show({ message: "Sending…", duration: null });
    }
  }

  undoSend(key: string): boolean {
    if (!this.outbox.undo(key)) return false;
    this.#dropUndo(key);
    const session = this.get(key);
    if (session) {
      session.setSending(false);
      if (
        session.state.placement === "inline" &&
        session.state.threadId &&
        !this.#hasInlineSlot(session.state.threadId)
      )
        session.setPlacement("docked");
      if (session.state.placement === "minimised") session.setPlacement("docked");
      session.requestFocus("body");
    }
    this.#deps.toast.show({ message: "Sending undone." });
    return true;
  }

  async schedule(key: string, at: Date): Promise<void> {
    const session = this.get(key);
    if (!session || session.state.sending || this.outbox.has(key)) return;
    session.setSendError(null);
    session.captureBody();
    session.setSending(true);
    try {
      await session.flushForSend();
    } catch (err) {
      session.setSending(false);
      session.setSendError(`The draft couldn't be saved, so it wasn't scheduled. ${explainSaveError(err)}`.trim());
      return;
    }
    const identity = session.identity;
    const emailId = session.draftId;
    if (!identity?.id || !identity.email || !emailId) {
      session.setSending(false);
      session.setSendError("No From address to send as. Reload Postern and try again.");
      return;
    }
    const recipients = session.content();
    let scheduled: Awaited<ReturnType<typeof scheduleDraft>>;
    try {
      scheduled = await scheduleDraft(this.#deps.client, {
        emailId,
        identityId: identity.id,
        from: identity.email,
        at,
      });
    } catch (err) {
      if (session.disposed || this.#disposed) return;
      session.setSending(false);
      session.setSendError(explainSendError(err));
      if (session.state.placement === "minimised") session.setPlacement("docked");
      session.requestFocus("window");
      if (!isQuietError(err))
        this.#deps.toast.show({ message: "Couldn't schedule the message. It's saved in Drafts.", duration: null });
      return;
    }
    this.#remove(session);
    session.dispose();
    if (recipients) this.#deps.recipients.remember([...recipients.to, ...recipients.cc, ...recipients.bcc]);
    this.scheduled.expect(scheduled.sendAt);
    this.#settled();
    const entry: UndoEntry = {
      label: "Send scheduled.",
      undo: async () => {
        await this.cancelScheduled(scheduled.submissionId, scheduled.emailId);
      },
    };
    setUndo(entry);
    this.#deps.toast.show({
      message: `Send scheduled for ${formatSendTime(scheduled.sendAt)}.`,
      action: { label: "Undo", onClick: () => void runUndo(entry) },
    });
  }

  async cancelScheduled(submissionId: Id, emailId: Id): Promise<"canceled" | "sent" | "failed"> {
    try {
      const outcome = await cancelScheduled(this.#deps.client, submissionId, emailId);
      if (outcome === "sent") {
        void this.scheduled.run();
        this.#deps.toast.show({ message: "The message was already sent." });
      } else {
        this.#settled();
        this.#deps.toast.show({ message: "Send canceled. The message is in Drafts." });
      }
      return outcome;
    } catch (err) {
      if (!isQuietError(err))
        this.#deps.toast.show({ message: "Couldn't cancel the send. Try again in a moment.", duration: null });
      return "failed";
    }
  }

  #dropUndo(key: string): void {
    const entry = this.#undo.get(key);
    if (!entry) return;
    this.#undo.delete(key);
    clearUndo(entry);
  }

  async threadDrafts(threadId: Id, signal?: AbortSignal): Promise<ThreadDrafts> {
    const r = this.#deps.client.request();
    const t = r.call("Thread/get", { ids: [threadId] });
    const g = r.call("Email/get", { ids: t.ref("/list/*/emailIds"), properties: ["id", "keywords", "mailboxIds"] });
    const res = await r.send({ signal });
    const order = res.get(t).list[0]?.emailIds ?? [];
    const byId = new Map(res.get(g).list.map((e) => [e.id, e]));
    const drafts = this.#deps.labels.mailboxIdForRole("drafts");
    const messages = order
      .map((id) => byId.get(id))
      .filter((e): e is NonNullable<typeof e> => e !== undefined)
      .map((e) => ({
        id: e.id,
        draft:
          e.keywords?.[DRAFT] === true &&
          e.keywords?.[SCHEDULED] !== true &&
          (!drafts || e.mailboxIds?.[drafts] === true),
        mailboxIds: e.mailboxIds ?? {},
      }));
    return { messages };
  }

  async draftOnlyConversation(threadId: Id, view: "trash" | "spam" | null, signal?: AbortSignal): Promise<Id | null> {
    const { messages } = await this.threadDrafts(threadId, signal);
    const trash = this.#deps.labels.mailboxIdForRole("trash");
    const junk = this.#deps.labels.mailboxIdForRole("junk");
    const inView = messages.filter((m) => {
      const inTrash = !!trash && m.mailboxIds[trash] === true;
      const inJunk = !!junk && m.mailboxIds[junk] === true;
      if (view === "trash") return inTrash;
      if (view === "spam") return inJunk;
      return !inTrash && !inJunk;
    });
    if (inView.length === 0 || !inView.every((m) => m.draft)) return null;
    const newest = inView[inView.length - 1] as { id: Id };
    return this.isGone(newest.id) ? null : newest.id;
  }

  async flushForSignOut(): Promise<void> {
    if (this.#disposed) return;
    this.#signingOut = true;
    const sends = (async () => {
      await Promise.allSettled([...this.#starting]);
      await this.outbox.sendAllNow();
    })();
    const saves = this.#sessions
      .filter((s) => !s.state.sending && !this.outbox.has(s.key))
      .map(async (s) => {
        s.captureBody();
        await s.flush();
      });
    await Promise.allSettled([sends, ...saves]);
  }

  dispose(): void {
    this.#disposed = true;
    this.scheduled.stop();
    for (const key of [...this.#undo.keys()]) this.#dropUndo(key);
    this.outbox.dispose();
    for (const s of this.#sessions) s.dispose();
    for (const u of this.#unsubscribe.values()) u();
    this.#unsubscribe.clear();
    this.#sessions = [];
    this.#emit();
  }

  activate(): void {
    this.#disposed = false;
    this.#signingOut = false;
    if (this.canSchedule) this.scheduled.start();
  }
}
