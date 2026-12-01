const ORIGIN = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i;

export function normalizeBase(base: string): string {
  return base.replace(/\/+$/, "");
}

export function rebaseUrl(url: string, base: string): string {
  const rest = url.replace(ORIGIN, "");
  const path = rest.startsWith("/") ? rest : `/${rest}`;
  return normalizeBase(base) + path;
}

/** Percent-encode everything except RFC 3986 unreserved characters (level-1 expansion). */
function encodeLevel1(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function expandTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{([^{}]+)\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`URL template variable {${name}} has no value`);
    return encodeLevel1(value);
  });
}

export function templateVariables(template: string): string[] {
  return [...template.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1] ?? "");
}
