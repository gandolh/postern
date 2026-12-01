import { escapePointer, JmapSetError, type Id, type JmapClient, type PatchObject } from "@postern/jmap";

export interface SubmitArgs {
  emailId: Id;
  identityId: Id;
  draftsMailboxId: Id | undefined;
  sentMailboxId: Id | undefined;
}

export interface Submitted {
  submissionId: Id;
  emailId: Id;
}

export function sentPatch(draftsMailboxId: Id | undefined, sentMailboxId: Id | undefined): PatchObject {
  const patch: PatchObject = { "keywords/$draft": null };
  if (sentMailboxId) {
    patch[`mailboxIds/${escapePointer(sentMailboxId)}`] = true;
    if (draftsMailboxId && draftsMailboxId !== sentMailboxId)
      patch[`mailboxIds/${escapePointer(draftsMailboxId)}`] = null;
  }
  return patch;
}

export async function submitDraft(client: JmapClient, args: SubmitArgs, signal?: AbortSignal): Promise<Submitted> {
  const res = await client.call(
    "EmailSubmission/set",
    {
      create: { send: { identityId: args.identityId, emailId: args.emailId } },
      onSuccessUpdateEmail: { "#send": sentPatch(args.draftsMailboxId, args.sentMailboxId) },
    },
    { signal },
  );
  const refused = res.notCreated?.["send"];
  if (refused) throw new JmapSetError("EmailSubmission/set", "send", refused);
  const created = res.created?.["send"];
  if (!created?.id)
    throw new JmapSetError("EmailSubmission/set", "send", {
      type: "serverFail",
      description: "No submission came back",
    });
  return { submissionId: created.id, emailId: args.emailId };
}
