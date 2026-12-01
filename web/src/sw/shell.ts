import { APP_HEADERS } from "./headers";
import { mayAnswerFromPrecache, servesShell } from "./routing";

export interface ManifestEntry {
  url: string;
  revision?: string | null;
  integrity?: string;
}

export interface ShellFile {
  url: string;
  pathname: string;
  integrity: string;
  contentType: string;
}

export interface ShellDeps {
  caches: Pick<CacheStorage, "open" | "keys" | "delete">;
  fetch: (input: Request | string, init?: RequestInit) => Promise<Response>;
  scopeUrl: string;
}

export const CACHE_PREFIX = "postern-shell-";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  png: "image/png",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  webmanifest: "application/manifest+json",
};

export function contentTypeFor(pathname: string): string | null {
  const ext = /\.([a-z0-9]+)$/i.exec(pathname)?.[1]?.toLowerCase();
  return (ext && TYPES[ext]) ?? null;
}

export function shellFiles(manifest: readonly (ManifestEntry | string)[], scopeUrl: string): Map<string, ShellFile> {
  const scope = new URL(scopeUrl);
  const files = new Map<string, ShellFile>();
  for (const entry of manifest) {
    if (
      typeof entry === "string" ||
      typeof entry.integrity !== "string" ||
      !/^sha256-[A-Za-z0-9+/]+=*$/.test(entry.integrity)
    )
      continue;
    const url = new URL(entry.url, scope);
    if (!mayAnswerFromPrecache(url, scope.origin, scope.pathname)) continue;
    const contentType = contentTypeFor(url.pathname);
    if (!contentType) continue;
    files.set(url.pathname, {
      url: url.origin + url.pathname,
      pathname: url.pathname,
      integrity: entry.integrity,
      contentType,
    });
  }
  return files;
}

export function cacheNameFor(files: ReadonlyMap<string, ShellFile>): string {
  const text = [...files.values()]
    .map((f) => `${f.pathname} ${f.integrity}`)
    .sort()
    .join("\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${CACHE_PREFIX}${h.toString(16).padStart(8, "0")}`;
}

export async function integrityOf(body: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", body));
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  return `sha256-${btoa(binary)}`;
}

async function matches(body: ArrayBuffer, integrity: string): Promise<boolean> {
  try {
    return (await integrityOf(body)) === integrity;
  } catch {
    return false;
  }
}

export function buildResponse(file: ShellFile, body: ArrayBuffer): Response {
  return new Response(body, {
    status: 200,
    statusText: "OK",
    headers: { ...APP_HEADERS, "content-type": file.contentType },
  });
}

export function pick(request: Request, files: ReadonlyMap<string, ShellFile>, scopeUrl: string): ShellFile | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  const scope = new URL(scopeUrl);
  if (request.mode === "navigate")
    return servesShell(url, scope.origin, scope.pathname) ? (files.get(`${scope.pathname}index.html`) ?? null) : null;
  if (!mayAnswerFromPrecache(url, scope.origin, scope.pathname)) return null;
  return files.get(url.pathname) ?? null;
}

export async function readVerified(file: ShellFile, cacheName: string, deps: ShellDeps): Promise<Response | null> {
  const cache = await deps.caches.open(cacheName);
  const hit = await cache.match(file.url);
  if (!hit) return null;
  let body: ArrayBuffer;
  try {
    body = await hit.arrayBuffer();
  } catch {
    body = new ArrayBuffer(0);
  }
  if (await matches(body, file.integrity)) return buildResponse(file, body);
  await cache.delete(file.url).catch(() => false);
  return null;
}

async function store(file: ShellFile, body: ArrayBuffer, cacheName: string, deps: ShellDeps): Promise<boolean> {
  if (!(await matches(body, file.integrity))) return false;
  const cache = await deps.caches.open(cacheName);
  await cache.put(file.url, buildResponse(file, body));
  return true;
}

export async function serve(
  file: ShellFile,
  request: Request,
  cacheName: string,
  deps: ShellDeps,
  waitUntil: (work: Promise<unknown>) => void = () => {},
): Promise<Response> {
  const cached = await readVerified(file, cacheName, deps).catch(() => null);
  if (cached) return cached;
  let response: Response;
  try {
    response = await deps.fetch(request);
  } catch {
    return Response.error();
  }
  if (response.ok && response.type === "basic") {
    const copy = response.clone();
    waitUntil(
      copy
        .arrayBuffer()
        .then((body) => store(file, body, cacheName, deps))
        .catch(() => false),
    );
  }
  return response;
}

export async function installShell(
  files: ReadonlyMap<string, ShellFile>,
  cacheName: string,
  deps: ShellDeps,
): Promise<{ stored: string[]; skipped: string[] }> {
  const stored: string[] = [];
  const skipped: string[] = [];
  await Promise.all(
    [...files.values()].map(async (file) => {
      try {
        const response = await deps.fetch(file.url, { cache: "no-cache", credentials: "same-origin" });
        if (!response.ok) throw new Error(String(response.status));
        if (await store(file, await response.arrayBuffer(), cacheName, deps)) stored.push(file.pathname);
        else skipped.push(file.pathname);
      } catch {
        skipped.push(file.pathname);
      }
    }),
  );
  return { stored: stored.sort(), skipped: skipped.sort() };
}

export async function cleanupCaches(current: string, deps: ShellDeps): Promise<string[]> {
  const legacy = `workbox-precache-v2-${deps.scopeUrl}`;
  const gone = (await deps.caches.keys()).filter(
    (name) => name === legacy || (name.startsWith(CACHE_PREFIX) && name !== current),
  );
  await Promise.all(gone.map((name) => deps.caches.delete(name)));
  return gone;
}
