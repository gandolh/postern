import type { CallArgs, RequestBuilder } from "../request.js";
import type { MethodName, MethodResponse } from "../types/methods.js";

export interface CallOptions {
  signal?: AbortSignal;
}

export interface MethodCaller {
  call<N extends MethodName>(name: N, args: CallArgs<N>, options?: CallOptions): Promise<MethodResponse<N>>;
  request(): RequestBuilder;
}

export interface ChangesOptions extends CallOptions {
  maxChanges?: number;
}
