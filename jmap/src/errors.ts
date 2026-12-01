import type { ProblemDetails, SetError } from "./types/core.js";

export class JmapError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class JmapNetworkError extends JmapError {}

export class JmapHttpError extends JmapError {
  readonly status: number;
  readonly problem: ProblemDetails | undefined;

  constructor(status: number, message: string, problem?: ProblemDetails) {
    super(message);
    this.status = status;
    this.problem = problem;
  }
}

export class JmapUnauthorizedError extends JmapHttpError {
  constructor(problem?: ProblemDetails) {
    super(401, problem?.detail ?? "Unauthorized", problem);
  }
}

export type RequestErrorType = "unknownCapability" | "notJSON" | "notRequest" | "limit" | (string & {});

export const REQUEST_ERROR_PREFIX = "urn:ietf:params:jmap:error:";

/**
 * A request-level error (RFC 8620 §3.6.1): the whole POST was rejected with
 * problem details whose type is `urn:ietf:params:jmap:error:*`.
 *
 * Stalwart 0.16 answers an unknown capability with `notRequest`, not
 * `unknownCapability`.
 */
export class JmapRequestError extends JmapHttpError {
  readonly type: string;
  readonly errorType: RequestErrorType;
  readonly limit: string | undefined;

  constructor(status: number, problem: ProblemDetails) {
    const errorType = problem.type.startsWith(REQUEST_ERROR_PREFIX)
      ? problem.type.slice(REQUEST_ERROR_PREFIX.length)
      : problem.type;
    super(status, `JMAP request error ${errorType}${problem.limit ? ` (${problem.limit})` : ""}`, problem);
    this.type = problem.type;
    this.errorType = errorType;
    this.limit = typeof problem.limit === "string" ? problem.limit : undefined;
  }
}

export type MethodErrorType =
  | "serverUnavailable"
  | "serverFail"
  | "serverPartialFail"
  | "unknownMethod"
  | "invalidArguments"
  | "invalidResultReference"
  | "forbidden"
  | "accountNotFound"
  | "accountNotSupportedByMethod"
  | "accountReadOnly"
  | "requestTooLarge"
  | "cannotCalculateChanges"
  | "anchorNotFound"
  | "unsupportedSort"
  | "unsupportedFilter"
  | "tooManyChanges"
  | "stateMismatch"
  | "fromAccountNotFound"
  | "fromAccountNotSupportedByMethod"
  | (string & {});

export class JmapMethodError extends JmapError {
  readonly type: MethodErrorType;
  readonly description: string | undefined;
  readonly method: string;
  readonly callId: string;
  readonly details: Record<string, unknown>;

  constructor(method: string, callId: string, details: Record<string, unknown>) {
    const type = typeof details["type"] === "string" ? details["type"] : "serverFail";
    const description = typeof details["description"] === "string" ? details["description"] : undefined;
    super(`${method} failed: ${type}${description ? `: ${description}` : ""}`);
    this.type = type;
    this.description = description;
    this.method = method;
    this.callId = callId;
    this.details = details;
  }
}

export class JmapCannotCalculateChangesError extends JmapMethodError {}

export function methodError(method: string, callId: string, details: Record<string, unknown>): JmapMethodError {
  if (details["type"] === "cannotCalculateChanges") return new JmapCannotCalculateChangesError(method, callId, details);
  return new JmapMethodError(method, callId, details);
}

export class JmapSetError extends JmapError {
  readonly type: string;
  readonly id: string;
  readonly error: SetError;

  constructor(method: string, id: string, error: SetError) {
    super(`${method} ${id}: ${error.type}${error.description ? `: ${error.description}` : ""}`);
    this.type = error.type;
    this.id = id;
    this.error = error;
  }
}

export class JmapLimitError extends JmapError {
  readonly limit: string;

  constructor(limit: string, message: string) {
    super(message);
    this.limit = limit;
  }
}

export class JmapProtocolError extends JmapError {}

export class JmapNoAccountError extends JmapError {}

export function isAbortError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err.name === "AbortError" || err.name === "TimeoutError")
  );
}
