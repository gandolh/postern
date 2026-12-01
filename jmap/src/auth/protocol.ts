import { isAbortError } from "../errors.js";
import type { FetchLike } from "../http.js";
import { SignInError, TokenEndpointError } from "./errors.js";

export const POSTERN_CLIENT_ID = "postern";

export const DEFAULT_SCOPE =
  "openid offline_access urn:ietf:params:oauth:scope:mail urn:ietf:params:oauth:scope:contacts";

export interface AuthCodeRequest {
  accountName: string;
  accountSecret: string;
  mfaToken?: string;
  clientId: string;
  redirectUri: string;
  scope?: string;
  codeChallenge: string;
}

export type AuthCodeResult = { type: "authenticated"; code: string } | { type: "mfaRequired" };

export interface TokenGrant {
  accessToken: string;
  refreshToken: string | undefined;
  expiresIn: number;
}

export interface UserInfo {
  sub: string;
  email: string;
  name: string | undefined;
}

async function post(fetchImpl: FetchLike, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, { method: "POST", ...init });
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new SignInError("network", "Could not reach the mail server", { cause: err });
  }
}

function retryAfter(res: Response): number | undefined {
  const value = Number(res.headers.get("retry-after"));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch (err) {
    if (isAbortError(err)) throw err;
    return undefined;
  }
}

export async function requestAuthCode(
  fetchImpl: FetchLike,
  baseUrl: string,
  request: AuthCodeRequest,
  signal?: AbortSignal,
): Promise<AuthCodeResult> {
  const body: Record<string, string> = {
    type: "authCode",
    accountName: request.accountName,
    accountSecret: request.accountSecret,
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    codeChallenge: request.codeChallenge,
    codeChallengeMethod: "S256",
  };
  if (request.scope) body["scope"] = request.scope;
  if (request.mfaToken !== undefined) body["mfaToken"] = request.mfaToken;
  const res = await post(fetchImpl, `${baseUrl}/api/auth`, {
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (res.status === 429) {
    await res.body?.cancel().catch(() => undefined);
    throw new SignInError("rateLimited", "Too many sign-in requests", { status: 429, retryAfter: retryAfter(res) });
  }
  if (res.status === 403) {
    await res.body?.cancel().catch(() => undefined);
    throw new SignInError("blocked", "This network is blocked after too many failed sign-ins", { status: 403 });
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    throw new SignInError("server", `Sign-in request failed with HTTP ${res.status}`, { status: res.status });
  }
  const answer = (await readJson(res)) as { type?: unknown; client_code?: unknown } | undefined;
  switch (answer?.type) {
    case "authenticated":
      if (typeof answer.client_code === "string" && answer.client_code)
        return { type: "authenticated", code: answer.client_code };
      break;
    case "mfaRequired":
      return { type: "mfaRequired" };
    case "failure":
      throw new SignInError("rejected", "The mail server refused the sign-in", { status: res.status });
  }
  throw new SignInError("server", "Unexpected answer from the sign-in endpoint", { status: res.status });
}

function form(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

async function tokenRequest(
  fetchImpl: FetchLike,
  baseUrl: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<TokenGrant> {
  const res = await post(fetchImpl, `${baseUrl}/auth/token`, {
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: form(params),
    signal,
  });
  if (res.status === 429) {
    await res.body?.cancel().catch(() => undefined);
    throw new SignInError("rateLimited", "Too many token requests", { status: 429, retryAfter: retryAfter(res) });
  }
  if (res.status === 403) {
    await res.body?.cancel().catch(() => undefined);
    throw new SignInError("blocked", "This network is blocked after too many failed sign-ins", { status: 403 });
  }
  const answer = (await readJson(res)) as
    { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; error?: unknown } | undefined;
  if (res.status === 400 || res.status === 401) {
    throw new TokenEndpointError(res.status, typeof answer?.error === "string" ? answer.error : "unknown_error");
  }
  if (!res.ok) throw new SignInError("server", `Token request failed with HTTP ${res.status}`, { status: res.status });
  if (typeof answer?.access_token !== "string" || !answer.access_token || typeof answer.expires_in !== "number") {
    throw new SignInError("server", "Unexpected answer from the token endpoint", { status: res.status });
  }
  return {
    accessToken: answer.access_token,
    refreshToken: typeof answer.refresh_token === "string" && answer.refresh_token ? answer.refresh_token : undefined,
    expiresIn: answer.expires_in,
  };
}

export function exchangeCode(
  fetchImpl: FetchLike,
  baseUrl: string,
  params: { code: string; clientId: string; redirectUri: string; codeVerifier: string },
  signal?: AbortSignal,
): Promise<TokenGrant> {
  return tokenRequest(
    fetchImpl,
    baseUrl,
    {
      grant_type: "authorization_code",
      code: params.code,
      client_id: params.clientId,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    },
    signal,
  );
}

export function refreshGrant(
  fetchImpl: FetchLike,
  baseUrl: string,
  params: { refreshToken: string; clientId: string },
  signal?: AbortSignal,
): Promise<TokenGrant> {
  return tokenRequest(
    fetchImpl,
    baseUrl,
    { grant_type: "refresh_token", refresh_token: params.refreshToken, client_id: params.clientId },
    signal,
  );
}

export async function fetchUserInfo(
  fetchImpl: FetchLike,
  baseUrl: string,
  accessToken: string,
  signal?: AbortSignal,
): Promise<UserInfo> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl}/auth/userinfo`, {
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
      signal,
    });
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new SignInError("network", "Could not reach the mail server", { cause: err });
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    throw new SignInError("server", `Account lookup failed with HTTP ${res.status}`, { status: res.status });
  }
  const info = (await readJson(res)) as
    { sub?: unknown; email?: unknown; preferred_username?: unknown; name?: unknown } | undefined;
  const email =
    typeof info?.email === "string"
      ? info.email
      : typeof info?.preferred_username === "string"
        ? info.preferred_username
        : undefined;
  if (typeof info?.sub !== "string" || !email)
    throw new SignInError("server", "Unexpected answer from the account lookup", { status: res.status });
  return { sub: info.sub, email, name: typeof info.name === "string" && info.name ? info.name : undefined };
}
