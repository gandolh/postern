import { fileURLToPath } from "node:url";

export const E2E_PORT = Number(process.env.POSTERN_E2E_PORT ?? 5193);

export const PROBE_PORT = Number(process.env.POSTERN_E2E_PROBE_PORT ?? 5194);

export const ORIGIN = `http://localhost:${E2E_PORT}`;

export const APP_URL = `${ORIGIN}/`;

export const PROBE_URL = `http://localhost:${PROBE_PORT}/probe/`;

export const CADDY_IMAGE = "caddy:2.11.7";
export const CADDY_CONTAINER = "postern-e2e-caddy";

export const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const E2E_DIR = fileURLToPath(new URL("../", import.meta.url));
export const DIST_DIR = fileURLToPath(new URL("../../dist/", import.meta.url));

export function isPosternUrl(url: string): boolean {
  if (url.startsWith("data:")) return true;
  if (url.startsWith(`blob:${ORIGIN}/`)) return true;
  return url.startsWith(`${ORIGIN}/`) || url === ORIGIN;
}
