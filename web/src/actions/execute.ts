import { JmapSetError, type Id, type MethodCaller, type SetError } from "@postern/jmap";
import { emptyPlan, isEmptyPlan, subPlan, type MessagePlan } from "./patches";

export interface SendResult {
  plan: MessagePlan;
  done: MessagePlan;
  failed: MessagePlan;
  errors: Record<Id, SetError>;
  newState: string | null;
}

export async function sendPlan(
  caller: MethodCaller,
  plan: MessagePlan,
  options: { signal?: AbortSignal } = {},
): Promise<SendResult> {
  if (isEmptyPlan(plan)) return { plan, done: plan, failed: emptyPlan(), errors: {}, newState: null };
  const res = await caller.call("Email/set", { update: plan.update }, options);
  const errors = res.notUpdated ?? {};
  const refused = new Set(Object.keys(errors));
  const ids = Object.keys(plan.update);
  return {
    plan,
    done: subPlan(
      plan,
      ids.filter((id) => !refused.has(id)),
    ),
    failed: subPlan(
      plan,
      ids.filter((id) => refused.has(id)),
    ),
    errors,
    newState: res.newState,
  };
}

export interface DestroyResult {
  destroyed: Id[];
  errors: Record<Id, SetError>;
}

export async function destroyMessages(
  caller: MethodCaller,
  ids: readonly Id[],
  options: { signal?: AbortSignal } = {},
): Promise<DestroyResult> {
  if (ids.length === 0) return { destroyed: [], errors: {} };
  const res = await caller.call("Email/set", { destroy: [...ids] }, options);
  return { destroyed: res.destroyed ?? [], errors: res.notDestroyed ?? {} };
}

export function firstSetError(errors: Record<Id, SetError>): JmapSetError | undefined {
  const [id, error] = Object.entries(errors)[0] ?? [];
  return id && error ? new JmapSetError("Email/set", id, error) : undefined;
}
