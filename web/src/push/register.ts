import { getDesktopNotifications } from "../notify/settings";
import { navigate, parseRoute } from "../shell/router";
import { OPEN, PUSH_VERIFICATION, readWorkerMessage, WILL_NOTIFY } from "../sw/protocol";
import { verificationInbox } from "./verification";

let signedIn = false;
let applyUpdate: (() => void) | null = null;

function maybeApplyUpdate(): void {
  if (!applyUpdate || signedIn || document.visibilityState !== "hidden") return;
  const apply = applyUpdate;
  applyUpdate = null;
  apply();
}

export function setSignedIn(on: boolean): void {
  signedIn = on;
  maybeApplyUpdate();
  maybeReload();
}

export function willNotifyHere(): boolean {
  return (
    signedIn &&
    getDesktopNotifications() &&
    typeof Notification !== "undefined" &&
    Notification.permission === "granted"
  );
}

export function handleWorkerMessage(data: unknown, ports: readonly MessagePort[]): void {
  const message = readWorkerMessage(data);
  if (!message) return;
  switch (message.type) {
    case PUSH_VERIFICATION:
      verificationInbox.receive(message.pushSubscriptionId, message.verificationCode);
      break;
    case OPEN:
      navigate(parseRoute(message.hash));
      break;
    case WILL_NOTIFY:
      ports[0]?.postMessage({ willNotify: willNotifyHere() });
      break;
  }
}

export function updateWaiting(apply: () => void): void {
  applyUpdate = apply;
  maybeApplyUpdate();
}

let reloadPending = false;

function maybeReload(): void {
  if (!reloadPending || signedIn || document.visibilityState !== "hidden") return;
  reloadPending = false;
  window.location.reload();
}

export function workerTookOver(): void {
  reloadPending = true;
  maybeReload();
}

export interface WorkerLike {
  scriptURL?: string;
}

export function acceptsSource(
  source: unknown,
  trusted: readonly (WorkerLike | null | undefined)[],
  scriptUrl: string,
): boolean {
  if (typeof source !== "object" || source === null) return false;
  if ((source as WorkerLike).scriptURL !== scriptUrl) return false;
  return trusted.some((worker) => worker !== null && worker !== undefined && worker === source);
}

function workerUrls(): { scope: string; scriptUrl: string } {
  const scope = import.meta.env.BASE_URL;
  return { scope, scriptUrl: new URL(`${scope}sw.js`, window.location.origin).href };
}

export async function receiveWorkerMessage(
  event: Pick<MessageEvent, "data" | "ports" | "source">,
  lookup: {
    controller: () => WorkerLike | null;
    active: () => Promise<WorkerLike | null | undefined>;
    scriptUrl: string;
  },
): Promise<boolean> {
  const controller = lookup.controller();
  const trusted =
    controller !== null && controller === event.source ? [controller] : [await lookup.active().catch(() => null)];
  if (!acceptsSource(event.source, trusted, lookup.scriptUrl)) return false;
  handleWorkerMessage(event.data, event.ports);
  return true;
}

export function listenToWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  const container = navigator.serviceWorker;
  const { scope, scriptUrl } = workerUrls();
  const lookup = {
    controller: () => container.controller,
    active: async () => (await container.getRegistration(scope))?.active,
    scriptUrl,
  };
  container.addEventListener("message", (event) => void receiveWorkerMessage(event, lookup));
  container.startMessages();
  document.addEventListener("visibilitychange", () => {
    maybeApplyUpdate();
    maybeReload();
  });
}
