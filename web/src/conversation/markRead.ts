import type { MethodCaller } from "@postern/jmap";
import { publishMailChange, publishPending } from "../actions/bus";
import type { Conversation, ConversationScope } from "../actions/conversation";
import { sendPlan } from "../actions/execute";
import { isEmptyPlan } from "../actions/patches";
import { planRead } from "../actions/plans";
import { isQuietError } from "../actions/runner";

export async function markReadOnOpen(
  caller: MethodCaller,
  conversation: Conversation,
  scope: ConversationScope,
  syncLabels: () => void,
): Promise<boolean> {
  const plan = planRead([conversation], scope, true);
  if (isEmptyPlan(plan)) return false;
  const answered = publishPending(plan.update);
  try {
    const result = await sendPlan(caller, plan);
    answered();
    if (!isEmptyPlan(result.failed)) publishMailChange({ kind: "patch", update: result.failed.inverse });
  } catch (err) {
    answered();
    publishMailChange({ kind: "patch", update: plan.inverse });
    // eslint-disable-next-line no-console -- A failed background mark-read has no UI of its own to report through.
    if (!isQuietError(err)) console.warn("Couldn't mark the conversation as read", err);
  } finally {
    answered();
  }
  syncLabels();
  publishMailChange({ kind: "settled" });
  return true;
}
