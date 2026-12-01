import type { DownloadParams, JmapClient } from "@postern/jmap";
import { rasterDataUrl } from "./inline";
import { isPdf, stripBidiControls } from "./kind";

export interface AttachmentRef {
  blobId: string;
  name: string | null;
  type: string;
}

const REVOKE_AFTER_MS = 60_000;

function later(url: string): void {
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

export function fileName(part: AttachmentRef): string {
  const name = stripBidiControls(part.name ?? "").trim();
  return name || "attachment";
}

export const MAX_PREVIEW_BYTES = 20_000_000;

async function bytesOf(
  client: JmapClient,
  part: AttachmentRef,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const params: DownloadParams = { blobId: part.blobId, name: fileName(part), type: "application/octet-stream" };
  const res = await client.blob.download(params, { signal });
  return new Uint8Array(await res.arrayBuffer());
}

export async function saveAttachment(client: JmapClient, part: AttachmentRef, signal?: AbortSignal): Promise<void> {
  const bytes = await bytesOf(client, part, signal);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(part);
  a.rel = "noopener";
  a.click();
  later(url);
}

export class NotPreviewableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotPreviewableError";
  }
}

export async function openPdf(client: JmapClient, part: AttachmentRef): Promise<void> {
  const tab = window.open("about:blank", "_blank");
  if (tab) {
    tab.opener = null;
    tab.document.title = fileName(part);
    tab.document.body.textContent = `Opening ${fileName(part)}…`;
  }
  try {
    const bytes = await bytesOf(client, part);
    if (!isPdf(bytes)) throw new NotPreviewableError("This file isn't a PDF.");
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    if (tab) tab.location.replace(url);
    else window.open(url, "_blank", "noopener,noreferrer");
    later(url);
  } catch (err) {
    tab?.close();
    throw err;
  }
}

export async function imageDataUrl(client: JmapClient, part: AttachmentRef, signal?: AbortSignal): Promise<string> {
  const bytes = await bytesOf(client, part, signal);
  if (bytes.length > MAX_PREVIEW_BYTES)
    throw new NotPreviewableError("This image is too large to preview. Download it instead.");
  const url = rasterDataUrl(bytes);
  if (!url) throw new NotPreviewableError("This file isn't an image Postern can show.");
  return url;
}
