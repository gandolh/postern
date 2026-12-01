export const API_PREFIX = "/webmail-api";

export const NAVIGATION_DENYLIST: readonly RegExp[] = [/^\/webmail-api(\/|$)/];

export function scopePath(base: string): string {
  const withLead = base.startsWith("/") ? base : `/${base}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

export function isApiPath(pathname: string): boolean {
  return pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`);
}

export function servesShell(url: URL, origin: string, scope: string): boolean {
  if (url.origin !== origin) return false;
  if (isApiPath(url.pathname)) return false;
  if (NAVIGATION_DENYLIST.some((re) => re.test(url.pathname))) return false;
  return url.pathname === scope || url.pathname.startsWith(scope) || url.pathname === scope.slice(0, -1);
}

export function mayAnswerFromPrecache(url: URL, origin: string, scope: string): boolean {
  return url.origin === origin && !isApiPath(url.pathname) && url.pathname.startsWith(scope);
}
