import { cidParts, isAbortError, normalizeCid, type DownloadParams, type EmailBodyPart } from "@postern/jmap";
import { sniffRaster } from "./kind";

export const MAX_INLINE_IMAGE_BYTES = 8_000_000;

export function findCids(html: string): Set<string> {
  const out = new Set<string>();
  for (const m of html.matchAll(/cid:([^\s"'()<>\\]+)/gi)) out.add(normalizeCid(`cid:${m[1] as string}`));
  return out;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export function rasterDataUrl(bytes: Uint8Array): string | null {
  const type = sniffRaster(bytes);
  return type ? `data:${type};base64,${base64(bytes)}` : null;
}

export interface InlineImages {
  urls: Map<string, string>;
  cids: Set<string>;
  deferred: Set<string>;
  deferredBytes: number;
}

export const MAX_INLINE_TOTAL_BYTES = 16_000_000;
export const MAX_INLINE_ON_REQUEST_BYTES = 20_000_000;

export interface InlineBudget {
  total?: number;
  perImage?: number;
}

type PartSource = { attachments?: EmailBodyPart[] | null; htmlBody?: EmailBodyPart[] | null };

function rasterPart(part: EmailBodyPart | undefined): part is EmailBodyPart & { blobId: string } {
  return !!part?.blobId && part.type.toLowerCase().startsWith("image/") && !/svg/i.test(part.type);
}

export async function cidPartsToInline(
  email: PartSource,
  wanted: Iterable<string>,
  fetchBlob: ((params: DownloadParams, signal: AbortSignal) => Promise<Blob>) | undefined,
  signal: AbortSignal,
  budget: InlineBudget = {},
): Promise<InlineImages> {
  const out: InlineImages = { urls: new Map(), cids: new Set(), deferred: new Set(), deferredBytes: 0 };
  if (!fetchBlob) return out;
  const total = budget.total ?? MAX_INLINE_TOTAL_BYTES;
  const perImage = budget.perImage ?? MAX_INLINE_IMAGE_BYTES;
  const parts = cidParts({ attachments: email.attachments ?? undefined, htmlBody: email.htmlBody ?? undefined });
  const chosen: [string, EmailBodyPart & { blobId: string }][] = [];
  let spent = 0;
  for (const cid of wanted) {
    const part = parts.get(cid);
    if (!rasterPart(part) || out.deferred.has(cid) || chosen.some(([c]) => c === cid)) continue;
    if (part.size > MAX_INLINE_ON_REQUEST_BYTES) continue;
    if (part.size > perImage || spent + part.size > total) {
      out.deferred.add(cid);
      out.deferredBytes += part.size;
      continue;
    }
    spent += part.size;
    chosen.push([cid, part]);
  }
  await Promise.all(
    chosen.map(async ([cid, part]) => {
      try {
        const blob = await fetchBlob({ blobId: part.blobId, name: part.name ?? cid, type: part.type }, signal);
        const url = rasterDataUrl(new Uint8Array(await blob.arrayBuffer()));
        if (url) {
          out.urls.set(cid, url);
          out.cids.add(cid);
        }
      } catch (err) {
        // eslint-disable-next-line no-console -- A failed inline image has no UI of its own to report through.
        if (!isAbortError(err)) console.warn("Inline image not loaded", err);
      }
    }),
  );
  return out;
}
