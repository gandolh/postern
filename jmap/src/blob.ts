import { JmapLimitError, JmapProtocolError } from "./errors.js";
import {
  assertOk,
  authorizedFetch,
  httpError,
  safeFetch,
  withAuthRetry,
  type AuthProvider,
  type FetchLike,
} from "./http.js";
import type { Limiter } from "./limiter.js";
import type { DownloadParams, Session } from "./session.js";
import type { Id, UploadResponse } from "./types/core.js";
import type { Email, EmailBodyPart } from "./types/mail.js";

export type UploadBody = Blob | ArrayBuffer | Uint8Array<ArrayBuffer> | string;

export interface UploadProgress {
  loaded: number;
  total: number;
}

export interface UploadRequest {
  url: string;
  body: UploadBody;
  contentType: string;
  authorization: string;
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
}

export interface UploadResult {
  status: number;
  statusText?: string;
  body: string;
  contentType: string | null;
}

export interface UploadTransport {
  send(request: UploadRequest): Promise<UploadResult>;
}

export function bodySize(body: UploadBody): number {
  if (typeof body === "string") return new TextEncoder().encode(body).byteLength;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return body.byteLength;
  return body.size;
}

export function fetchUploadTransport(fetchImpl: FetchLike): UploadTransport {
  return {
    async send(req) {
      const total = bodySize(req.body);
      req.onProgress?.({ loaded: 0, total });
      const res = await safeFetch(fetchImpl, req.url, {
        method: "POST",
        headers: { authorization: req.authorization, "content-type": req.contentType },
        body: req.body as RequestInit["body"],
        signal: req.signal,
      });
      const text = await res.text();
      if (res.ok) req.onProgress?.({ loaded: total, total });
      return {
        status: res.status,
        statusText: res.statusText,
        body: text,
        contentType: res.headers.get("content-type"),
      };
    },
  };
}

export interface UploadOptions {
  type: string;
  accountId?: Id;
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
}

export interface BlobDeps {
  ensureSession(signal?: AbortSignal): Promise<Session>;
  currentSession(): Session;
  auth: AuthProvider;
  fetch: FetchLike;
  transport: UploadTransport;
  uploads: Limiter;
}

export class BlobMethods {
  readonly #d: BlobDeps;
  constructor(deps: BlobDeps) {
    this.#d = deps;
  }

  async upload(body: UploadBody, options: UploadOptions): Promise<UploadResponse> {
    const session = await this.#d.ensureSession(options.signal);
    const size = bodySize(body);
    if (size > session.limits.maxSizeUpload) {
      throw new JmapLimitError(
        "maxSizeUpload",
        `Upload of ${size} bytes is over the server's ${session.limits.maxSizeUpload}`,
      );
    }
    const url = session.uploadUrlFor(options.accountId);
    const result = await this.#d.uploads.run(() =>
      withAuthRetry(this.#d.auth, (authorization) =>
        this.#d.transport.send({
          url,
          body,
          contentType: options.type,
          authorization,
          signal: options.signal,
          onProgress: options.onProgress,
        }),
      ),
    );
    if (result.status < 200 || result.status > 299) {
      throw httpError(result.status, result.statusText ?? "", result.body, result.contentType);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(result.body);
    } catch {
      throw new JmapProtocolError("Upload response is not JSON");
    }
    if (!parsed || typeof (parsed as UploadResponse).blobId !== "string")
      throw new JmapProtocolError("Upload response has no blobId");
    return parsed as UploadResponse;
  }

  downloadUrl(params: DownloadParams): string {
    return this.#d.currentSession().downloadUrlFor(params);
  }

  async download(params: DownloadParams, options: { signal?: AbortSignal } = {}): Promise<Response> {
    const session = await this.#d.ensureSession(options.signal);
    const res = await authorizedFetch(this.#d.fetch, this.#d.auth, session.downloadUrlFor(params), {
      signal: options.signal,
    });
    return assertOk(res);
  }

  cidUrls(email: CidSource): Map<string, string> {
    const session = this.#d.currentSession();
    const out = new Map<string, string>();
    for (const [cid, params] of cidDownloads(email)) out.set(cid, session.downloadUrlFor(params));
    return out;
  }
}

export type CidSource = Partial<Pick<Email, "bodyStructure" | "attachments" | "htmlBody">>;

export function normalizeCid(value: string): string {
  let v = value.trim();
  if (/^cid:/i.test(v)) {
    v = v.slice(4);
    try {
      v = decodeURIComponent(v);
    } catch {
      // Leave malformed escapes as they are.
    }
  }
  if (v.startsWith("<") && v.endsWith(">")) v = v.slice(1, -1);
  return v;
}

function walk(part: EmailBodyPart | null | undefined, visit: (p: EmailBodyPart) => void): void {
  if (!part) return;
  visit(part);
  for (const sub of part.subParts ?? []) walk(sub, visit);
}

export function cidParts(email: CidSource): Map<string, EmailBodyPart> {
  const out = new Map<string, EmailBodyPart>();
  const add = (p: EmailBodyPart): void => {
    if (!p.cid || !p.blobId) return;
    const cid = normalizeCid(p.cid);
    if (!out.has(cid)) out.set(cid, p);
  };
  walk(email.bodyStructure, add);
  for (const p of email.attachments ?? []) add(p);
  for (const p of email.htmlBody ?? []) add(p);
  return out;
}

export function cidDownloads(email: CidSource): Map<string, DownloadParams> {
  const out = new Map<string, DownloadParams>();
  for (const [cid, part] of cidParts(email)) {
    out.set(cid, { blobId: part.blobId as Id, name: part.name ?? cid, type: part.type });
  }
  return out;
}

export function resolveCid(email: CidSource, url: string): DownloadParams | undefined {
  return cidDownloads(email).get(normalizeCid(url));
}
