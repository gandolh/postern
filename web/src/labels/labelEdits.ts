import { JmapSetError, type Id, type MethodCaller, type SetError } from "@postern/jmap";
import { ensureAllMail, type AllMailLabels } from "../actions/allMail";
import {
  cleanLabelName,
  isEditable,
  planLabelRemoval,
  planPromoteChildren,
  validateLabelName,
  validateNesting,
  type LabelShape,
} from "../actions/labels";

export class LabelEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LabelEditError";
  }
}

export interface LabelEditDeps {
  caller: MethodCaller;
  labels: AllMailLabels & { getSnapshot(): { labels: readonly LabelShape[] } };
}

const CHUNK = 200;

function shapes(deps: LabelEditDeps): readonly LabelShape[] {
  return deps.labels.getSnapshot().labels;
}

function refusal(error: SetError | undefined, fallback: string): LabelEditError {
  switch (error?.type) {
    case "alreadyExists":
      return new LabelEditError("A label with that name already exists there.");
    case "forbidden":
      return new LabelEditError("The server doesn't allow that change.");
    default:
      return new LabelEditError(error?.description ? `${fallback} (${error.description})` : fallback);
  }
}

async function setMailbox(
  deps: LabelEditDeps,
  args: Parameters<MethodCaller["call"]>[1],
  fallback: string,
  id: Id,
): Promise<void> {
  const res = await deps.caller.call("Mailbox/set", args as never);
  const error = res.notCreated?.[id] ?? res.notUpdated?.[id] ?? res.notDestroyed?.[id];
  if (error) throw refusal(error, fallback);
}

export async function createLabel(deps: LabelEditDeps, name: string, parentId: Id | null = null): Promise<Id> {
  const labels = shapes(deps);
  const problem = validateLabelName(name, parentId, labels);
  if (problem) throw new LabelEditError(problem);
  if (parentId !== null) {
    const parent = labels.find((l) => l.id === parentId);
    if (!parent || !isEditable(parent)) throw new LabelEditError("Labels can only be nested under other labels.");
  }
  const res = await deps.caller.call("Mailbox/set", {
    create: { new: { name: cleanLabelName(name), parentId, isSubscribed: true } },
  });
  const id = res.created?.["new"]?.id;
  if (!id) throw refusal(res.notCreated?.["new"], "Couldn't create the label.");
  await deps.labels.sync();
  return id;
}

export async function renameLabel(deps: LabelEditDeps, id: Id, name: string): Promise<void> {
  const labels = shapes(deps);
  const self = labels.find((l) => l.id === id);
  if (!self) throw new LabelEditError("That label doesn't exist.");
  if (!isEditable(self)) throw new LabelEditError("System labels can't be renamed.");
  const problem = validateLabelName(name, self.parentId, labels, id);
  if (problem) throw new LabelEditError(problem);
  if (cleanLabelName(name) !== self.name) {
    await setMailbox(deps, { update: { [id]: { name: cleanLabelName(name) } } }, "Couldn't rename the label.", id);
  }
  await deps.labels.sync();
}

export async function nestLabel(deps: LabelEditDeps, id: Id, parentId: Id | null): Promise<void> {
  const problem = validateNesting(shapes(deps), id, parentId);
  if (problem) throw new LabelEditError(problem);
  await setMailbox(deps, { update: { [id]: { parentId } } }, "Couldn't move the label.", id);
  await deps.labels.sync();
}

export async function setLabelSubscribed(deps: LabelEditDeps, id: Id, subscribed: boolean): Promise<void> {
  const self = shapes(deps).find((l) => l.id === id);
  if (!self) throw new LabelEditError("That label doesn't exist.");
  if (!isEditable(self)) throw new LabelEditError("System labels can't be hidden.");
  await setMailbox(deps, { update: { [id]: { isSubscribed: subscribed } } }, "Couldn't change the label.", id);
  await deps.labels.sync();
}

export interface DeleteLabelResult {
  archived: number;
  emptied: number;
}

async function messagesIn(caller: MethodCaller, labelId: Id): Promise<{ id: Id; mailboxIds: Record<Id, true> }[]> {
  const ids: Id[] = [];
  for (let position = 0; ;) {
    const res = await caller.call("Email/query", { filter: { inMailbox: labelId }, position, limit: 500 });
    ids.push(...res.ids);
    position += res.ids.length;
    if (res.ids.length === 0 || (res.total !== undefined && position >= res.total) || res.ids.length < 500) break;
  }
  const out: { id: Id; mailboxIds: Record<Id, true> }[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const res = await caller.call("Email/get", { ids: ids.slice(i, i + CHUNK), properties: ["id", "mailboxIds"] });
    for (const m of res.list) out.push({ id: m.id, mailboxIds: m.mailboxIds });
  }
  return out;
}

export async function deleteLabel(deps: LabelEditDeps, id: Id): Promise<DeleteLabelResult> {
  const labels = shapes(deps);
  const self = labels.find((l) => l.id === id);
  if (!self) throw new LabelEditError("That label doesn't exist.");
  if (!isEditable(self)) throw new LabelEditError("System labels can't be deleted.");
  const promote = planPromoteChildren(labels, id);
  if ("error" in promote) throw new LabelEditError(promote.error);

  const messages = await messagesIn(deps.caller, id);
  const needsArchive = messages.some((m) => Object.keys(m.mailboxIds).every((mb) => mb === id));
  const archiveId = needsArchive ? await ensureAllMail(deps.caller, deps.labels) : undefined;
  const removal = planLabelRemoval(messages, id, archiveId);
  const entries = Object.entries(removal.update);
  for (let i = 0; i < entries.length; i += CHUNK) {
    const update = Object.fromEntries(entries.slice(i, i + CHUNK));
    const res = await deps.caller.call("Email/set", { update });
    const [failedId, failed] = Object.entries(res.notUpdated ?? {})[0] ?? [];
    if (failedId && failed) throw new JmapSetError("Email/set", failedId, failed);
  }

  if (Object.keys(promote.update).length > 0) {
    const res = await deps.caller.call("Mailbox/set", { update: promote.update });
    const [failedId, failed] = Object.entries(res.notUpdated ?? {})[0] ?? [];
    if (failedId && failed) throw refusal(failed, "Couldn't keep the sublabels.");
  }
  await setMailbox(deps, { destroy: [id], onDestroyRemoveEmails: false }, "Couldn't delete the label.", id);
  await deps.labels.sync();
  return { archived: removal.orphans.length, emptied: messages.length };
}
