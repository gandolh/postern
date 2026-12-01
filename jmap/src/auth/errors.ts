import { JmapError, JmapUnauthorizedError } from "../errors.js";

export type SignInFailure = "rejected" | "rateLimited" | "blocked" | "network" | "server";

export class SignInError extends JmapError {
  readonly reason: SignInFailure;
  readonly status: number | undefined;
  readonly retryAfter: number | undefined;

  constructor(
    reason: SignInFailure,
    message: string,
    options: { status?: number; retryAfter?: number; cause?: unknown } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.reason = reason;
    this.status = options.status;
    this.retryAfter = options.retryAfter;
  }
}

export class TokenEndpointError extends JmapError {
  readonly status: number;
  readonly error: string;

  constructor(status: number, error: string) {
    super(`Token endpoint refused: ${error} (HTTP ${status})`);
    this.status = status;
    this.error = error;
  }
}

export class SessionExpiredError extends JmapUnauthorizedError {
  constructor() {
    super({
      type: "about:blank",
      status: 401,
      title: "Session expired",
      detail: "The session expired; sign in again.",
    });
  }
}

export class SignedOutError extends JmapUnauthorizedError {
  constructor() {
    super({ type: "about:blank", status: 401, title: "Signed out", detail: "Not signed in." });
  }
}
