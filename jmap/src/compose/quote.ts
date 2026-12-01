import type { EmailAddress } from "../types/mail.js";
import { formatAddress } from "./address.js";

export interface QuoteSource {
  from: readonly EmailAddress[] | null;
  to?: readonly EmailAddress[] | null;
  cc?: readonly EmailAddress[] | null;
  subject?: string | null;
  sentAt?: string | null;
  receivedAt: string;
}

export interface QuoteFormat {
  locale?: string;
  timeZone?: string;
}

export interface Quote {
  html: string;
  text: string;
}

export const QUOTE_CLASS = "postern_quote";
export const QUOTE_BLOCK_STYLE = "margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c] as string);
}

export function textToHtml(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  return lines.map((line) => (line === "" ? "<div><br></div>" : `<div>${escapeHtml(line)}</div>`)).join("");
}

export function formatQuoteDate(iso: string, format: QuoteFormat = {}): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const locale = format.locale ?? "en-US";
  const day = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: format.timeZone,
  }).format(date);
  const time = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: format.timeZone,
  }).format(date);
  return `${day} at ${time}`;
}

export function quoteAttribution(message: QuoteSource, format: QuoteFormat = {}): string {
  const when = formatQuoteDate(message.sentAt ?? message.receivedAt, format);
  const from = message.from?.[0];
  const who = from ? formatPerson(from) : "someone";
  return when ? `On ${when}, ${who} wrote:` : `${who} wrote:`;
}

function formatPerson(a: EmailAddress): string {
  const name = a.name?.trim();
  return name ? `${name} <${a.email}>` : a.email;
}

export function quotePlainText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => (line.startsWith(">") ? `>${line}` : line === "" ? ">" : `> ${line}`))
    .join("\n");
}

export function replyQuote(message: QuoteSource, originalText: string, format: QuoteFormat = {}): Quote {
  const attribution = quoteAttribution(message, format);
  const body = originalText.replace(/\r\n?/g, "\n").trimEnd();
  return {
    text: `${attribution}\n${quotePlainText(body)}`,
    html:
      `<div class="gmail_quote ${QUOTE_CLASS}">` +
      `<div class="gmail_attr">${escapeHtml(attribution)}<br></div>` +
      `<blockquote class="gmail_quote" style="${QUOTE_BLOCK_STYLE}">${textToHtml(body)}</blockquote>` +
      `</div>`,
  };
}

export function forwardHeaderLines(message: QuoteSource, format: QuoteFormat = {}): string[] {
  const list = (addresses: readonly EmailAddress[] | null | undefined) =>
    (addresses ?? []).map(formatAddress).join(", ");
  const lines = [
    "---------- Forwarded message ---------",
    `From: ${list(message.from)}`,
    `Date: ${formatQuoteDate(message.sentAt ?? message.receivedAt, format)}`,
    `Subject: ${message.subject ?? ""}`,
  ];
  if (message.to?.length) lines.push(`To: ${list(message.to)}`);
  if (message.cc?.length) lines.push(`Cc: ${list(message.cc)}`);
  return lines;
}

export function forwardQuote(message: QuoteSource, originalText: string, format: QuoteFormat = {}): Quote {
  const lines = forwardHeaderLines(message, format);
  const body = originalText.replace(/\r\n?/g, "\n").trimEnd();
  return {
    text: `${lines.join("\n")}\n\n${body}`,
    html:
      `<div class="gmail_quote ${QUOTE_CLASS}">` +
      `<div class="gmail_attr">${lines.map(escapeHtml).join("<br>")}<br></div><br>` +
      textToHtml(body) +
      `</div>`,
  };
}

const ATTACHMENT_WORDS = /\b(?:attach(?:ed|ing|ment|ments)|enclos(?:ed|ing))\b/i;

export function mentionsAttachment(ownText: string): boolean {
  return ownText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .some((line) => !line.trimStart().startsWith(">") && ATTACHMENT_WORDS.test(line));
}
