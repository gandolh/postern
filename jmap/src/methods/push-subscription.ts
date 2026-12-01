import { JmapProtocolError, JmapSetError } from "../errors.js";
import type { CallArgs } from "../request.js";
import type { Id, UTCDate } from "../types/core.js";
import type { PushSubscriptionGetResponse, PushSubscriptionSetResponse } from "../types/methods.js";
import type { PushSubscription, PushSubscriptionCreate, PushVerification } from "../types/push.js";
import type { CallOptions, MethodCaller } from "./caller.js";

export interface CreatedPushSubscription {
  id: Id;
  expires: UTCDate | null;
}

export class PushSubscriptionMethods {
  readonly #c: MethodCaller;
  constructor(caller: MethodCaller) {
    this.#c = caller;
  }

  get(args: CallArgs<"PushSubscription/get"> = {}, options?: CallOptions): Promise<PushSubscriptionGetResponse> {
    return this.#c.call("PushSubscription/get", args, options);
  }

  set(args: CallArgs<"PushSubscription/set">, options?: CallOptions): Promise<PushSubscriptionSetResponse> {
    return this.#c.call("PushSubscription/set", args, options);
  }

  async create(subscription: PushSubscriptionCreate, options?: CallOptions): Promise<CreatedPushSubscription> {
    const res = await this.set({ create: { sub: subscription } }, options);
    const error = res.notCreated?.["sub"];
    if (error) throw new JmapSetError("PushSubscription/set", "sub", error);
    const created = res.created?.["sub"];
    if (!created?.id) throw new JmapProtocolError("PushSubscription/set created nothing");
    return { id: created.id, expires: created.expires ?? null };
  }

  verify(id: Id, verificationCode: string, options?: CallOptions): Promise<void> {
    return this.#update(id, { verificationCode }, options);
  }

  update(id: Id, patch: Partial<Pick<PushSubscription, "expires" | "types">>, options?: CallOptions): Promise<void> {
    return this.#update(id, patch, options);
  }

  async destroy(id: Id, options?: CallOptions): Promise<void> {
    const res = await this.set({ destroy: [id] }, options);
    const error = res.notDestroyed?.[id];
    if (error) throw new JmapSetError("PushSubscription/set", id, error);
  }

  async #update(id: Id, patch: Partial<PushSubscription>, options?: CallOptions): Promise<void> {
    const res = await this.set({ update: { [id]: patch } }, options);
    const error = res.notUpdated?.[id];
    if (error) throw new JmapSetError("PushSubscription/set", id, error);
  }
}

export function isPushVerification(value: unknown): value is PushVerification {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { "@type"?: unknown })["@type"] === "PushVerification" &&
    typeof (value as PushVerification).verificationCode === "string"
  );
}
