import {
  JmapHttpError,
  JmapLimitError,
  JmapNetworkError,
  JmapProtocolError,
  JmapUnauthorizedError,
  bodySize,
  type Id,
  type JmapClient,
  type UploadProgress,
  type UploadRequest,
  type UploadResult,
  type UploadTransport,
} from "@postern/jmap";

export function xhrUploadTransport(createXhr: () => XMLHttpRequest = () => new XMLHttpRequest()): UploadTransport {
  return {
    send(req: UploadRequest): Promise<UploadResult> {
      return new Promise<UploadResult>((resolve, reject) => {
        const total = bodySize(req.body);
        const xhr = createXhr();
        const abort = () => xhr.abort();
        const done = () => req.signal?.removeEventListener("abort", abort);
        if (req.signal?.aborted) {
          reject(new DOMException("The upload was cancelled.", "AbortError"));
          return;
        }
        xhr.open("POST", req.url);
        xhr.setRequestHeader("Authorization", req.authorization);
        xhr.setRequestHeader("Content-Type", req.contentType);
        xhr.responseType = "text";
        xhr.upload.onprogress = (event) =>
          req.onProgress?.({ loaded: event.loaded, total: event.lengthComputable ? event.total : total });
        xhr.onload = () => {
          done();
          if (xhr.status >= 200 && xhr.status < 300) req.onProgress?.({ loaded: total, total });
          resolve({
            status: xhr.status,
            statusText: xhr.statusText,
            body: xhr.responseText,
            contentType: xhr.getResponseHeader("content-type"),
          });
        };
        xhr.onerror = () => {
          done();
          reject(new JmapNetworkError("The upload could not reach the mail server."));
        };
        xhr.ontimeout = xhr.onerror;
        xhr.onabort = () => {
          done();
          reject(new DOMException("The upload was cancelled.", "AbortError"));
        };
        req.signal?.addEventListener("abort", abort, { once: true });
        req.onProgress?.({ loaded: 0, total });
        xhr.send(req.body);
      });
    },
  };
}

export interface UploadFileOptions {
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
  transport?: UploadTransport;
}

export interface UploadedBlob {
  blobId: Id;
  type: string;
  size: number;
}

export async function uploadFile(
  client: JmapClient,
  file: Blob,
  options: UploadFileOptions = {},
): Promise<UploadedBlob> {
  const session = await client.ensureSession(options.signal);
  const limit = session.limits.maxSizeUpload;
  if (file.size > limit)
    throw new JmapLimitError("maxSizeUpload", `The file is ${file.size} bytes; the server takes up to ${limit}.`);
  const transport = options.transport ?? xhrUploadTransport();
  const type = file.type || "application/octet-stream";
  const attempt = async () =>
    transport.send({
      url: session.uploadUrlFor(),
      body: file,
      contentType: type,
      authorization: await client.auth.authorization(),
      signal: options.signal,
      onProgress: options.onProgress,
    });
  let result = await attempt();
  if (result.status === 401 && client.auth.onUnauthorized && (await client.auth.onUnauthorized()))
    result = await attempt();
  if (result.status === 401) throw new JmapUnauthorizedError();
  if (result.status < 200 || result.status > 299) {
    throw new JmapHttpError(
      result.status,
      result.status === 413
        ? "The file is too large for the mail server."
        : `Upload failed (${result.status} ${result.statusText ?? ""})`.trim(),
    );
  }
  let parsed: { blobId?: unknown; type?: unknown; size?: unknown };
  try {
    parsed = JSON.parse(result.body) as typeof parsed;
  } catch {
    throw new JmapProtocolError("The upload answer is not JSON");
  }
  if (typeof parsed.blobId !== "string") throw new JmapProtocolError("The upload answer has no blobId");
  return {
    blobId: parsed.blobId,
    type: typeof parsed.type === "string" ? parsed.type : type,
    size: typeof parsed.size === "number" ? parsed.size : file.size,
  };
}
