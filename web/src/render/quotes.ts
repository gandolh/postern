export const QUOTE_ATTR = "data-postern-quote";

export const ATTRIBUTION =
  /(?:^|\n|\s)(?:On|Le|Am|El|Il|În|In data|Op)\b[\s\S]{0,400}?(?:wrote|a écrit|schrieb|escribió|ha scritto|a scris|scrisse|schreef)\s*:\s*$/i;

function textOf(node: Node | null): string {
  return (node?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function nothingAfter(node: Node, root: Node): boolean {
  for (let n: Node | null = node; n && n !== root; n = n.parentNode) {
    for (let s = n.nextSibling; s; s = s.nextSibling) {
      if (textOf(s) !== "") return false;
      if (s.nodeType === 1 && (s as Element).querySelector?.("img")) return false;
      if (s.nodeType === 1 && (s as Element).nodeName.toLowerCase() === "img") return false;
    }
  }
  return true;
}

function somethingBefore(node: Node, root: Node): boolean {
  for (let n: Node | null = node; n && n !== root; n = n.parentNode) {
    for (let s = n.previousSibling; s; s = s.previousSibling) {
      if (textOf(s) !== "") return true;
      if (
        s.nodeType === 1 &&
        ((s as Element).nodeName.toLowerCase() === "img" || (s as Element).querySelector?.("img"))
      )
        return true;
    }
  }
  return false;
}

function mark(node: Node): void {
  const doc = node.ownerDocument;
  if (!doc) return;
  if (node.nodeType === 1) {
    (node as Element).setAttribute(QUOTE_ATTR, "");
    return;
  }
  const span = doc.createElement("span");
  span.setAttribute(QUOTE_ATTR, "");
  node.parentNode?.replaceChild(span, node);
  span.append(node);
}

function attributionBefore(quote: Element): Node[] {
  const out: Node[] = [];
  for (let s = quote.previousSibling; s; s = s.previousSibling) {
    if (s.nodeType === 1 && s.nodeName.toLowerCase() === "br") {
      out.push(s);
      continue;
    }
    const text = textOf(s);
    if (text === "") {
      out.push(s);
      continue;
    }
    if (text.length < 500 && ATTRIBUTION.test(text)) {
      out.push(s);
      return out;
    }
    return [];
  }
  return [];
}

function candidates(body: Element): Node[][] {
  const out: Node[][] = [];
  const outermost = (selector: string) =>
    Array.from(body.querySelectorAll(selector)).filter((el) => !el.parentElement?.closest(selector));

  for (const el of outermost(".gmail_quote, .yahoo_quoted")) out.push([el]);
  for (const el of outermost("blockquote[type=cite]")) {
    const prefix = el.previousElementSibling;
    if (prefix?.classList.contains("moz-cite-prefix")) out.push([prefix, el]);
    else out.push([...attributionBefore(el), el]);
  }
  for (const start of Array.from(body.querySelectorAll("#divRplyFwdMsg, #appendonsend"))) {
    const run: Node[] = [];
    for (let n: Node | null = start; n; n = n.nextSibling) run.push(n);
    const hr = start.previousElementSibling;
    if (hr?.nodeName.toLowerCase() === "hr") run.unshift(hr);
    out.push(run);
  }
  for (const el of outermost("blockquote")) {
    const before = attributionBefore(el);
    if (before.length > 0) out.push([...before, el]);
  }
  return out;
}

export function markQuote(body: Element): boolean {
  for (const run of candidates(body)) {
    const first = run[0];
    const last = run[run.length - 1];
    if (!first || !last) continue;
    if (!nothingAfter(last, body) || !somethingBefore(first, body)) continue;
    for (const node of run) mark(node);
    return true;
  }
  return false;
}

export interface SplitText {
  main: string;
  quote: string | null;
}

export function splitPlainQuote(text: string): SplitText {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  const original = lines.findIndex((l) =>
    /^\s*-{2,}\s*(Original Message|Forwarded message|Mesaj original|Ursprüngliche Nachricht)\s*-{2,}\s*$/i.test(l),
  );
  let start: number;
  if (original > 0) {
    start = original;
  } else {
    let end = lines.length - 1;
    while (end >= 0 && (lines[end] as string).trim() === "") end--;
    let i = end;
    let quoted = 0;
    while (i >= 0 && (/^\s*>/.test(lines[i] as string) || (lines[i] as string).trim() === "")) {
      if (/^\s*>/.test(lines[i] as string)) quoted++;
      i--;
    }
    if (quoted === 0) return { main: text, quote: null };
    start = i + 1;
    const one = (lines[i] ?? "").trim();
    const two = `${(lines[i - 1] ?? "").trim()} ${one}`;
    if (one.length < 500 && ATTRIBUTION.test(one)) start = i;
    else if (i > 0 && two.length < 1000 && ATTRIBUTION.test(two)) start = i - 1;
  }
  const main = lines.slice(0, start).join("\n").trimEnd();
  if (main.trim() === "") return { main: text, quote: null };
  return { main, quote: lines.slice(start).join("\n") };
}
