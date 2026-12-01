import {
  JmapHttpError,
  JmapNetworkError,
  JmapRequestError,
  JmapUnauthorizedError,
  REQUEST_ERROR_PREFIX,
  isAbortError,
} from "./errors.js";
import type { ProblemDetails } from "./types/core.js";

export interface AuthProvider {
  authorization(): Promise<string> | string;
  onUnauthorized?(): Promise<boolean> | boolean;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface HasStatus {
  status: number;
}

export async function withAuthRetry<R extends HasStatus>(
  auth: AuthProvider,
  attempt: (authorization: string) => Promise<R>,
  discard?: (result: R) => Promise<void> | void,
): Promise<R> {
  const first = await attempt(await auth.authorization());
  if (first.status !== 401 || !auth.onUnauthorized) return first;
  await discard?.(first);
  if (!(await auth.onUnauthorized())) return first;
  return attempt(await auth.authorization());
}

export function parseProblem(text: string, contentType: string | null): ProblemDetails | undefined {
  if (!contentType || !/json/i.test(contentType)) return undefined;
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === "object" && typeof (value as { type?: unknown }).type === "string") {
      return value as ProblemDetails;
    }
  } catch {
    // Not JSON after all.
  }
  return undefined;
}

export function httpError(status: number, statusText: string, text: string, contentType: string | null): Error {
  const problem = parseProblem(text, contentType);
  if (status === 401) return new JmapUnauthorizedError(problem);
  if (problem?.type.startsWith(REQUEST_ERROR_PREFIX)) return new JmapRequestError(status, problem);
  const detail = problem?.detail ?? problem?.title ?? statusText;
  return new JmapHttpError(status, `HTTP ${status}${detail ? `: ${detail}` : ""}`, problem);
}

export async function assertOk(res: Response): Promise<Response> {
  if (res.ok) return res;
  const text = await res.text().catch(() => "");
  throw httpError(res.status, res.statusText, text, res.headers.get("content-type"));
}

export async function safeFetch(fetchImpl: FetchLike, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new JmapNetworkError(`Network error: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
  }
}

export async function authorizedFetch(
  fetchImpl: FetchLike,
  auth: AuthProvider,
  url: string,
  init: RequestInit & { headers?: Record<string, string> } = {},
): Promise<Response> {
  const res = await withAuthRetry(
    auth,
    (authorization) => safeFetch(fetchImpl, url, { ...init, headers: { ...init.headers, authorization } }),
    (r) => r.body?.cancel().catch(() => undefined),
  );
  if (res.status === 401) await assertOk(res);
  return res;
}
