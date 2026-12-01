export const DOLLAR_VARIABLE = "postern_dollar";

export interface QuotedString {
  text: string;
  encoded: boolean;
  dollar: boolean;
}

export function quoteSieve(value: string): QuotedString {
  let encoded = false;
  let dollar = false;
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const ch = value.charAt(i);
    const code = ch.charCodeAt(0);
    if (ch === '"') {
      out += '\\"';
    } else if (ch === "$" && value[i + 1] === "{") {
      out += "${" + DOLLAR_VARIABLE + "}";
      dollar = true;
    } else if (ch === "\\" || code < 0x20 || code === 0x7f) {
      out += "${hex:" + code.toString(16).toUpperCase().padStart(2, "0") + "}";
      encoded = true;
    } else {
      out += ch;
    }
  }
  return { text: `"${out}"`, encoded, dollar };
}

export class SieveStringError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SieveStringError";
  }
}

export function decodeSieveText(content: string): string {
  let out = "";
  let i = 0;
  while (i < content.length) {
    const ch = content.charAt(i);
    if (ch === "$" && content[i + 1] === "{") {
      const end = content.indexOf("}", i + 2);
      if (end < 0) throw new SieveStringError("An unfinished ${ in a string.");
      const inner = content.slice(i + 2, end);
      if (inner.toLowerCase() === DOLLAR_VARIABLE) {
        out += "$";
        i = end + 1;
        continue;
      }
      const m = /^(hex|unicode)\s*:\s*([0-9a-fA-F\s]*)$/i.exec(inner);
      if (!m) throw new SieveStringError(`A variable reference \${${inner}} where Postern writes plain text.`);
      const kind = (m[1] ?? "").toLowerCase();
      const parts = (m[2] ?? "").trim().split(/\s+/).filter(Boolean);
      if (parts.length === 0) throw new SieveStringError(`An empty \${${inner}}.`);
      if (kind === "hex") {
        if (parts.some((p) => p.length > 2)) throw new SieveStringError(`A bad hex sequence \${${inner}}.`);
        out += new TextDecoder().decode(Uint8Array.from(parts.map((p) => parseInt(p, 16))));
      } else {
        for (const p of parts) {
          const cp = parseInt(p, 16);
          if (cp > 0x10ffff) throw new SieveStringError(`A bad unicode sequence \${${inner}}.`);
          out += String.fromCodePoint(cp);
        }
      }
      i = end + 1;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}
