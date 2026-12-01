import { normalizeCid } from "@postern/jmap";

const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export const RASTER_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"] as const;

const RASTER_DATA_URL = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]*$/i;

export function safeLinkUrl(raw: string): string | null {
  const value = raw.trim();
  if (value === "") return null;
  if (/^#[^\s]*$/.test(value)) return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  return LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
}

export type ImageUrlDecision = { kind: "keep"; url: string } | { kind: "blocked" } | { kind: "drop" };

export interface ImageUrlContext {
  allowRemote: boolean;
  cidUrls?: ReadonlyMap<string, string>;
}

export function imageUrl(raw: string, ctx: ImageUrlContext): ImageUrlDecision {
  const value = raw.trim();
  if (value === "") return { kind: "drop" };
  if (/^cid:/i.test(value)) {
    const url = ctx.cidUrls?.get(normalizeCid(value));
    return url ? { kind: "keep", url } : { kind: "drop" };
  }
  if (/^data:/i.test(value)) return RASTER_DATA_URL.test(value) ? { kind: "keep", url: value } : { kind: "drop" };
  let url: URL;
  try {
    url = new URL(value.startsWith("//") ? `https:${value}` : value);
  } catch {
    return { kind: "drop" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { kind: "drop" };
  if (!ctx.allowRemote) return { kind: "blocked" };
  url.protocol = "https:";
  return { kind: "keep", url: url.href };
}

export interface SrcsetCandidate {
  url: string;
  descriptor: string;
}

export function parseSrcset(value: string): SrcsetCandidate[] {
  const out: SrcsetCandidate[] = [];
  let i = 0;
  const n = value.length;
  const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c);
  while (i < n) {
    while (i < n && (isSpace(value[i]) || value[i] === ",")) i++;
    if (i >= n) break;
    let url = "";
    while (i < n && !isSpace(value[i])) url += value[i++];
    let descriptor = "";
    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
    } else {
      let depth = 0;
      while (i < n) {
        const c = value[i] as string;
        if (c === "(") depth++;
        else if (c === ")") depth = Math.max(0, depth - 1);
        else if (c === "," && depth === 0) break;
        descriptor += c;
        i++;
      }
      descriptor = descriptor.trim();
    }
    if (url) out.push({ url, descriptor });
  }
  return out;
}

export function rewriteSrcset(value: string, ctx: ImageUrlContext, onBlocked: () => void): string | null {
  const kept: string[] = [];
  for (const candidate of parseSrcset(value)) {
    const decision = imageUrl(candidate.url, ctx);
    if (decision.kind === "blocked") onBlocked();
    if (decision.kind === "keep" && /^https:/i.test(decision.url)) {
      kept.push(candidate.descriptor ? `${decision.url} ${candidate.descriptor}` : decision.url);
    }
  }
  return kept.length > 0 ? kept.join(", ") : null;
}

export function linkHost(href: string): string | null {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:" ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}
