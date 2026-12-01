import { imageUrl, type ImageUrlContext } from "./urls";

export interface CssContext extends ImageUrlContext {
  onBlocked?: () => void;
}

function decodeOnce(css: string): string {
  return css.replace(
    /\\(?:([0-9a-f]{1,6})[ \t\n\r\f]?|(\r\n|[\n\r\f])|([\s\S]))/gi,
    (_whole, hex: string | undefined, newline: string | undefined, char: string | undefined) => {
      if (newline !== undefined) return "";
      if (hex !== undefined) {
        const code = parseInt(hex, 16);
        if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "�";
        return String.fromCodePoint(code);
      }
      return char ?? "";
    },
  );
}

const MAX_DECODE_PASSES = 8;

export function decodeCssEscapes(css: string): string {
  let out = css;
  for (let i = 0; i < MAX_DECODE_PASSES; i++) {
    const next = decodeOnce(out);
    if (next === out) break;
    out = next;
  }
  return out.replace(/\\/g, "");
}

function atRuleEnd(css: string, start: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ";" && depth === 0) return i + 1;
    else if (c === "{" && depth === 0) {
      let braces = 0;
      for (let j = i; j < css.length; j++) {
        if (css[j] === "{") braces++;
        else if (css[j] === "}" && --braces === 0) return j + 1;
      }
      return css.length;
    }
  }
  return css.length;
}

const DROPPED_AT_RULES = /@(?:-[a-z]+-)?(?:import|font-face|namespace|charset)\b/gi;

function removeAtRules(css: string): string {
  let out = "";
  let at = 0;
  for (let m = DROPPED_AT_RULES.exec(css); m; m = DROPPED_AT_RULES.exec(css)) {
    if (m.index < at) continue;
    out += css.slice(at, m.index);
    at = atRuleEnd(css, m.index);
    DROPPED_AT_RULES.lastIndex = at;
  }
  DROPPED_AT_RULES.lastIndex = 0;
  return out + css.slice(at);
}

function closingParen(css: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return -1;
}

function replaceFunctions(css: string, name: RegExp, replace: (arg: string) => string): string {
  let out = "";
  let at = 0;
  const re = new RegExp(`(?<![\\w-])(?:${name.source})\\(`, "gi");
  for (let m = re.exec(css); m; m = re.exec(css)) {
    if (m.index < at) continue;
    const open = m.index + m[0].length - 1;
    const close = closingParen(css, open);
    out += css.slice(at, m.index);
    if (close === -1) {
      return out + replace("");
    }
    out += replace(css.slice(open + 1, close));
    at = close + 1;
    re.lastIndex = at;
  }
  return out + css.slice(at);
}

function urlArgument(arg: string): string {
  const trimmed = arg.trim();
  const quoted = /^(["'])([\s\S]*)\1$/.exec(trimmed);
  return quoted ? (quoted[2] as string) : trimmed;
}

const SAFE_POSITIONS = new Set(["static", "relative", "inherit", "initial", "unset", "revert", "revert-layer"]);

function neutralisePositions(css: string): string {
  return css.replace(/(^|[^\w-])position\s*:([^;}]*)/gi, (whole, lead: string, value: string) => {
    const bare = value
      .replace(/!\s*important/i, "")
      .trim()
      .toLowerCase();
    return SAFE_POSITIONS.has(bare) ? whole : `${lead}position:static`;
  });
}

export function sanitizeCss(css: string, ctx: CssContext): string {
  let out = decodeCssEscapes(css);
  out = out.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, " ");
  out = out.replace(/</g, "");
  out = removeAtRules(out);
  out = out.replace(/@layer\b[^{;]*/gi, (prelude) => prelude.replace(/\bpostern/gi, "message-postern"));
  out = replaceFunctions(out, /(?:-[a-z]+-)?image-set/, () => "none");
  out = replaceFunctions(out, /url/, (arg) => {
    const decision = imageUrl(urlArgument(arg), ctx);
    if (decision.kind === "keep") return `url("${decision.url.replace(/["\\\n\r\f]/g, (c) => encodeURIComponent(c))}")`;
    if (decision.kind === "blocked") ctx.onBlocked?.();
    return "none";
  });
  out = neutralisePositions(out);
  out = out
    .replace(/expression\s*\(/gi, "none(")
    .replace(/-moz-binding/gi, "-x-binding")
    .replace(/(^|[^\w-])behavior\s*:/gi, "$1-x-behavior:");
  return out;
}

export function setsColours(css: string): boolean {
  return /(^|[\s;{])(color|background(-color|-image)?)\s*:/i.test(css);
}
