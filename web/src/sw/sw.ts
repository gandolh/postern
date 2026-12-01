/// <reference lib="webworker" />

import {
  anyVisible,
  appWindows,
  clickHash,
  notificationsFor,
  openMessage,
  parsePushPayload,
  windowForClick,
} from "./notify";
import { mayRequestUpdate, SKIP_WAITING, WILL_NOTIFY } from "./protocol";
import { scopePath } from "./routing";
import {
  cacheNameFor,
  cleanupCaches,
  installShell,
  pick,
  serve,
  shellFiles,
  type ManifestEntry,
  type ShellDeps,
} from "./shell";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | ManifestEntry)[] };

const SCOPE = scopePath(import.meta.env.BASE_URL);
const ORIGIN = self.location.origin;
const ICON = `${SCOPE}pwa-192x192.png`;
const BADGE = `${SCOPE}pwa-badge-96x96.png`;
const ASK_TIMEOUT_MS = 1000;

const SHELL_DEPS: ShellDeps = {
  caches: self.caches,
  fetch: (input, init) => self.fetch(input, init),
  scopeUrl: `${ORIGIN}${SCOPE}`,
};
const FILES = shellFiles(self.__WB_MANIFEST, SHELL_DEPS.scopeUrl);
const CACHE = cacheNameFor(FILES);

self.addEventListener("install", (event) => {
  event.waitUntil(installShell(FILES, CACHE, SHELL_DEPS));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(cleanupCaches(CACHE, SHELL_DEPS));
});

self.addEventListener("fetch", (event) => {
  const file = pick(event.request, FILES, SHELL_DEPS.scopeUrl);
  if (!file) return;
  event.respondWith(serve(file, event.request, CACHE, SHELL_DEPS, (work) => event.waitUntil(work)));
});

self.addEventListener("message", (event) => {
  if ((event.data as { type?: unknown } | null)?.type !== SKIP_WAITING) return;
  if (mayRequestUpdate(event.source, ORIGIN, SCOPE)) void self.skipWaiting();
});

function windows(): Promise<readonly WindowClient[]> {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true });
}

function willNotify(client: WindowClient): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), ASK_TIMEOUT_MS);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve((event.data as { willNotify?: unknown } | null)?.willNotify === true);
    };
    client.postMessage({ type: WILL_NOTIFY }, [channel.port2]);
  });
}

function readJson(data: PushMessageData | null): unknown {
  try {
    return data?.json() as unknown;
  } catch {
    return null;
  }
}

async function onPush(data: PushMessageData | null): Promise<void> {
  const payload = parsePushPayload(readJson(data));
  const open = appWindows(await windows(), ORIGIN, SCOPE);

  if (payload.kind === "verification") {
    for (const w of open) w.postMessage(payload.message);
    return;
  }

  const notifications = notificationsFor(payload, { icon: ICON, badge: BADGE });
  if (notifications.length === 0) return;
  if (anyVisible(open)) return;
  if (open.length > 0 && (await Promise.all(open.map(willNotify))).some(Boolean)) return;

  await Promise.all(notifications.map((n) => self.registration.showNotification(n.title, n.options)));
}

async function onClick(data: unknown): Promise<void> {
  const hash = clickHash(data);
  const target = windowForClick(appWindows(await windows(), ORIGIN, SCOPE));
  if (target) {
    target.postMessage(openMessage(hash));
    try {
      await target.focus();
      return;
    } catch {
      // Not allowed to focus (no user activation left): open a window instead.
    }
  }
  await self.clients.openWindow(`${SCOPE}${hash}`);
}

self.addEventListener("push", (event) => {
  event.waitUntil(onPush(event.data));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(onClick(event.notification.data));
});
