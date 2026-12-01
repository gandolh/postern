import { FLAG_ATTR } from "./flag";
import type { SanitizedHtml } from "./sanitize";
import { QUOTE_ATTR } from "./quotes";

export const MESSAGE_FRAME_SANDBOX = "allow-popups allow-popups-to-escape-sandbox";

export const VIEWER_FRAME_SANDBOX = "";

export interface FrameView {
  foldQuote: boolean;
  theme: "light" | "dark";
  allowRemote: boolean;
}

export function frameCsp(allowRemote: boolean): string {
  return [
    "default-src 'none'",
    `img-src data:${allowRemote ? " https:" : ""}`,
    "style-src 'unsafe-inline'",
    "font-src 'none'",
    "media-src 'none'",
    "script-src 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join("; ");
}

const PALETTE = {
  light: { background: "#ffffff", text: "#18201c", muted: "#4e5853", link: "#1c6a57", border: "#d5dcd8" },
  dark: { background: "#191f1c", text: "#e3e9e5", muted: "#aab5af", link: "#72cbae", border: "#36403b" },
} as const;

export const FRAME_FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const FRAME_FONT_SIZE = 16;
export const FRAME_LINE_HEIGHT = 1.5;

function baseCss(scheme: "light" | "dark"): string {
  const p = PALETTE[scheme];
  return `@layer postern-first;
@layer postern-first{[${FLAG_ATTR}]::before,[${FLAG_ATTR}]::after{content:none!important;display:none!important}}
:root{color-scheme:${scheme}}
html,body{margin:0;padding:0}
body{font-family:${FRAME_FONT_FAMILY};font-size:${FRAME_FONT_SIZE}px;line-height:${FRAME_LINE_HEIGHT};color:${p.text};background:${p.background};overflow-wrap:break-word}
a{color:${p.link}}
img{max-width:100%;height:auto}
pre{white-space:pre-wrap}
blockquote{margin:0 0 0 .8ex;padding-left:1ex;border-left:1px solid ${p.border}}
table{max-width:100%}`;
}

function overridesCss(foldQuote: boolean): string {
  return `html,html body{position:static!important}
html body{overflow:auto!important;min-height:0!important}
${foldQuote ? `[${QUOTE_ATTR}]{display:none!important}` : ""}`;
}

export function frameScheme(clean: Pick<SanitizedHtml, "ownColours">, theme: "light" | "dark"): "light" | "dark" {
  return clean.ownColours ? "light" : theme;
}

export function buildSrcdoc(
  clean: Pick<SanitizedHtml, "headHtml" | "bodyHtml" | "ownColours">,
  view: FrameView,
): string {
  const scheme = frameScheme(clean, view.theme);
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${frameCsp(view.allowRemote)}">
<meta name="referrer" content="no-referrer">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta name="color-scheme" content="${scheme}">
<style>${baseCss(scheme)}</style>
${clean.headHtml}
<style>${overridesCss(view.foldQuote)}</style>
</head>${clean.bodyHtml}</html>`;
}

export function textAsHtml(text: string): string {
  const escaped = text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
  return `<div style="white-space:pre-wrap">${escaped}</div>`;
}
