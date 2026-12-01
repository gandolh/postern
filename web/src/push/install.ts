import { registerSW } from "virtual:pwa-register";
import { listenToWorker, updateWaiting, workerTookOver } from "./register";

export function registerWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  listenToWorker();
  const update = registerSW({
    onNeedRefresh() {
      updateWaiting(() => void update(true));
    },
    onNeedReload() {
      workerTookOver();
    },
  });
}
