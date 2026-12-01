import createDOMPurify, { type Config, type DOMPurify, type UponSanitizeAttributeHookEvent } from "dompurify";
import { safeLinkUrl } from "../../render/urls";

export type SanitizeMode = "paste" | "load";

export interface EditorSanitizeOptions {
  mode: SanitizeMode;
  cidUrls?: ReadonlyMap<string, string>;
}

export interface PendingImage {
  img: HTMLImageElement;
  dataUrl: string;
}

export interface EditorFragment {
  fragment: DocumentFragment;
  pending: PendingImage[];
}

export const CID_ATTR = "data-postern-cid";

export const KEPT_CLASSES = new Set([
  "gmail_quote",
  "gmail_attr",
  "gmail_signature",
  "postern_quote",
  "postern_signature",
]);

export const EDITOR_TAGS = [
  "div",
  "p",
  "br",
  "span",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "strike",
  "del",
  "sub",
  "sup",
  "code",
  "pre",
  "a",
  "ul",
  "ol",
  "li",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "img",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "td",
  "th",
  "caption",
] as const;

const CONFIG: Config & { RETURN_DOM_FRAGMENT: true } = {
  ALLOWED_TAGS: [...EDITOR_TAGS],
  ALLOWED_ATTR: ["href", "src", "alt", "width", "height", "class", "style", "start", "colspan", "rowspan", "title"],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  KEEP_CONTENT: true,
  RETURN_DOM_FRAGMENT: true,
};

const RASTER_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i;

let purifier: DOMPurify | null = null;
let current: EditorSanitizeOptions | null = null;

function linkUrl(raw: string): string | null {
  const url = safeLinkUrl(raw);
  return url && !url.startsWith("#") ? url : null;
}

function onAttribute(node: Element, data: UponSanitizeAttributeHookEvent): void {
  const options = current;
  if (!options) return;
  const name = data.attrName;
  const value = data.attrValue;
  if (name === "href") {
    const url = node.nodeName.toLowerCase() === "a" ? linkUrl(value) : null;
    if (url) data.attrValue = url;
    else data.keepAttr = false;
    return;
  }
  if (name === "src") {
    const src = value.trim();
    if (node.nodeName.toLowerCase() !== "img") {
      data.keepAttr = false;
    } else if (options.mode === "paste" && RASTER_DATA_URL.test(src)) {
      data.attrValue = src.replace(/\s+/g, "");
    } else if (options.mode === "load" && /^cid:/i.test(src)) {
      let cid = src.slice(4);
      try {
        cid = decodeURIComponent(cid);
      } catch {
        // keep as written
      }
      cid = cid.replace(/^<|>$/g, "").toLowerCase();
      if (options.cidUrls?.has(cid)) data.attrValue = `cid:${cid}`;
      else data.keepAttr = false;
    } else {
      data.keepAttr = false;
    }
    return;
  }
  if (name === "class") {
    if (options.mode === "paste") {
      data.keepAttr = false;
      return;
    }
    const kept = value.split(/\s+/).filter((c) => KEPT_CLASSES.has(c));
    if (kept.length) data.attrValue = kept.join(" ");
    else data.keepAttr = false;
    return;
  }
  if ((name === "width" || name === "height") && !/^\d{1,4}$/.test(value.trim())) {
    data.keepAttr = false;
    return;
  }
  if (name === "start" && !/^\d{1,6}$/.test(value.trim())) data.keepAttr = false;
}

function getPurifier(): DOMPurify {
  if (purifier) return purifier;
  const p = createDOMPurify(window);
  p.addHook("uponSanitizeAttribute", onAttribute);
  purifier = p;
  return p;
}

const BOLD = /font-weight\s*:\s*(?:bold|bolder|[6-9]00)\b/i;
const ITALIC = /font-style\s*:\s*(?:italic|oblique)\b/i;
const UNDERLINE = /text-decoration(?:-line)?\s*:[^;]*\bunderline\b/i;
const STRIKE = /text-decoration(?:-line)?\s*:[^;]*\bline-through\b/i;

function styleToTags(root: DocumentFragment): void {
  const doc = root.ownerDocument;
  for (const el of Array.from(root.querySelectorAll("[style]"))) {
    const style = el.getAttribute("style") ?? "";
    el.removeAttribute("style");
    const wraps: string[] = [];
    if (BOLD.test(style) && !el.closest("b, strong, h1, h2, h3, h4, h5, h6, th")) wraps.push("b");
    if (ITALIC.test(style) && !el.closest("i, em")) wraps.push("i");
    if (UNDERLINE.test(style) && !el.closest("u, a")) wraps.push("u");
    if (STRIKE.test(style) && !el.closest("s, strike, del")) wraps.push("s");
    for (const tag of wraps) {
      const wrapper = doc.createElement(tag);
      while (el.firstChild) wrapper.append(el.firstChild);
      el.append(wrapper);
    }
  }
}

const BLOCKISH = new Set([
  "DIV",
  "P",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "PRE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HR",
  "TABLE",
  "THEAD",
  "TBODY",
  "TFOOT",
  "TR",
  "TD",
  "TH",
  "CAPTION",
]);

function collapseWhitespace(root: DocumentFragment): void {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n as Text);
  for (const t of texts) {
    if (t.parentElement?.closest("pre")) continue;
    const collapsed = t.data.replace(/[ \t\n\r\f]+/g, " ");
    if (collapsed.trim() === "" && collapsed !== "") {
      const prev = t.previousSibling;
      const next = t.nextSibling;
      const parentBlock = !t.parentElement || BLOCKISH.has(t.parentElement.nodeName);
      if (
        !prev ||
        !next ||
        BLOCKISH.has(prev.nodeName) ||
        BLOCKISH.has(next.nodeName) ||
        (parentBlock && (prev.nodeName === "BR" || next.nodeName === "BR"))
      ) {
        t.remove();
        continue;
      }
    }
    if (collapsed !== t.data) t.data = collapsed;
  }
}

function unwrapBareSpans(root: DocumentFragment): void {
  for (const span of Array.from(root.querySelectorAll("span"))) {
    if (span.attributes.length > 0) continue;
    span.replaceWith(...Array.from(span.childNodes));
  }
}

export function sanitizeForEditor(html: string, options: EditorSanitizeOptions): EditorFragment {
  const p = getPurifier();
  current = options;
  let dirty: DocumentFragment;
  try {
    dirty = p.sanitize(html, CONFIG);
  } finally {
    current = null;
  }
  styleToTags(dirty);
  unwrapBareSpans(dirty);
  collapseWhitespace(dirty);
  for (const img of Array.from(dirty.querySelectorAll("img"))) {
    if (!img.getAttribute("src")) img.remove();
  }
  if (options.mode === "load") {
    for (const img of Array.from(dirty.querySelectorAll("img"))) {
      const cid = /^cid:(.+)$/.exec(img.getAttribute("src") ?? "")?.[1];
      const url = cid ? options.cidUrls?.get(cid) : undefined;
      if (cid && url) {
        img.setAttribute("src", url);
        img.setAttribute(CID_ATTR, cid);
      } else img.remove();
    }
  }
  const fragment = document.importNode(dirty, true);
  const pending: PendingImage[] = [];
  if (options.mode === "paste") {
    for (const img of Array.from(fragment.querySelectorAll("img"))) {
      const src = img.getAttribute("src") ?? "";
      if (RASTER_DATA_URL.test(src)) pending.push({ img, dataUrl: src });
      else img.remove();
    }
  }
  return { fragment, pending };
}

export function textToFragment(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    const div = document.createElement("div");
    if (line === "") div.append(document.createElement("br"));
    else div.append(document.createTextNode(line));
    fragment.append(div);
  }
  return fragment;
}

export function dataUrlToFile(dataUrl: string, name: string): File | null {
  const match = /^data:(image\/(?:png|jpeg|gif|webp));base64,([a-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) return null;
  const type = (match[1] as string).toLowerCase();
  let binary: string;
  try {
    binary = atob(match[2] as string);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const ext = type.split("/")[1] === "jpeg" ? "jpg" : type.split("/")[1];
  return new File([bytes], `${name}.${ext}`, { type });
}
