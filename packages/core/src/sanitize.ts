import type { Finding } from "./types.ts";

const namedEntities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", colon: ":",
  zerowidthspace: "\u200b", zwnj: "\u200c", zwj: "\u200d", lrm: "\u200e", rlm: "\u200f",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]*);/gi, (entity, name: string) => {
    if (name[0] !== "#") return Object.hasOwn(namedEntities, name.toLowerCase()) ? namedEntities[name.toLowerCase()] : entity;
    const hex = name[1].toLowerCase() === "x";
    const value = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return value > 0 && value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff)
      ? String.fromCodePoint(value) : "\ufffd";
  });
}

function record(findings: Map<string, Finding>, kind: string, sample: string, count = 1): void {
  const existing = findings.get(kind);
  findings.set(kind, { kind, count: (existing?.count ?? 0) + count, sample: existing?.sample ?? sample });
}

const textRemovals = [
  ["zero-width", /[\u00ad\u034f\u180e\u200b-\u200d\u2060\ufeff]/gu],
  ["bidi-control", /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu],
  ["unicode-tag", /[\u{e0000}-\u{e007f}]+/gu],
] as const;

export const maxRemovedTextChars = 4_000;
const emojiLeft = /\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?$/u;
const emojiRight = /^\p{Extended_Pictographic}/u;

export function sanitizeText(input: string): { text: string; findings: Finding[]; removedText: string[] } {
  const findings = new Map<string, Finding>();
  const removedText: string[] = [];
  let remaining = maxRemovedTextChars;
  let text = input;
  for (const [kind, pattern] of textRemovals) {
    text = text.replace(pattern, (match: string, offset: number, value: string) => {
      if (match === "\u200d" && emojiLeft.test(value.slice(Math.max(0, offset - 6), offset))
        && emojiRight.test(value.slice(offset + 1, offset + 3))) return match;
      if (kind === "unicode-tag" && remaining > 0) {
        // Only printable Unicode tags carry characters. Language and cancel tags are delimiters.
        const runs = match.split(/[\u{e0000}-\u{e001f}\u{e007f}]/u);
        for (const run of runs) {
          if (remaining <= 0) break;
          let decoded = "";
          for (const tag of run) {
            if (decoded.length === remaining) break;
            decoded += String.fromCharCode(tag.codePointAt(0)! - 0xe0000);
          }
          if (decoded.trim()) {
            removedText.push(decoded);
            remaining -= decoded.length + 1;
          }
        }
      }
      record(findings, kind, "U+" + match.codePointAt(0)!.toString(16).toUpperCase(), kind === "unicode-tag" ? match.length / 2 : 1);
      return "";
    });
  }
  return { text: text.normalize("NFKC"), findings: [...findings.values()], removedText };
}

const inlineColors: Record<string, string> = {
  black: "000000", white: "ffffff", red: "ff0000", green: "008000", blue: "0000ff",
  gray: "808080", grey: "808080", silver: "c0c0c0", yellow: "ffff00", lime: "00ff00",
  aqua: "00ffff", cyan: "00ffff", magenta: "ff00ff", fuchsia: "ff00ff",
};

function colorKey(value: string): string {
  if (Object.hasOwn(inlineColors, value)) return inlineColors[value];
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(value)?.[1];
  if (hex) {
    const expanded = hex.length <= 4 ? hex.replace(/./g, "$&$&") : hex;
    return expanded.length === 8 && expanded.endsWith("ff") ? expanded.slice(0, 6) : expanded;
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?%?)[,\s]+(\d+(?:\.\d+)?%?)[,\s]+(\d+(?:\.\d+)?%?)(?:\s*[,/]\s*(1|100%))?\s*\)$/.exec(value);
  if (rgb) {
    return rgb.slice(1, 4).map((part) => {
      const scale = part.endsWith("%") ? 255 / 100 : 1;
      return Math.min(255, Math.round(Number.parseFloat(part) * scale)).toString(16).padStart(2, "0");
    }).join("");
  }
  return value.replace(/\s+/g, "");
}

function styleDeclarations(raw: string): Map<string, string> {
  const styles = new Map<string, { value: string; important: boolean }>();
  const declarations = raw.toLowerCase().replace(/\/\*[\s\S]*?\*\//g, "").split(";");
  for (const declaration of declarations) {
    const separator = declaration.indexOf(":");
    if (separator < 0) continue;
    const property = declaration.slice(0, separator).trim();
    const value = declaration.slice(separator + 1).trim();
    const important = /\s*!\s*important$/.test(value);
    if (important || !styles.get(property)?.important) {
      styles.set(property, { value: value.replace(/\s*!\s*important$/, ""), important });
    }
  }
  return new Map([...styles].map(([key, { value }]) => [key, value]));
}

function offscreen(value: string): boolean {
  const distance = /^(-\d+(?:\.\d+)?)(px|em|rem|%|vw|vh)$/.exec(value);
  if (!distance) return false;
  const [, amount, unit] = distance;
  return Number(amount) <= (unit === "px" ? -1000 : unit === "em" || unit === "rem" ? -64 : -100);
}

function hiddenKind(name: string, attrs: ReadonlyMap<string, string>): string | undefined {
  if (nonContent.has(name)) return `html-${name}`;
  if (attrs.has("hidden") || attrs.get("aria-hidden")?.trim().toLowerCase() === "true"
    || (name === "input" && attrs.get("type")?.toLowerCase() === "hidden")) return "hidden-attribute";
  const style = styleDeclarations(attrs.get("style") ?? "");
  if (style.get("display") === "none") return "css-display";
  if (["hidden", "collapse"].includes(style.get("visibility") ?? "")) return "css-visibility";
  if (/^[+-]?(?:0+(?:\.0*)?|\.0+)%?$/.test(style.get("opacity") ?? "")) return "css-opacity";
  const font = style.get("font-size") ?? "";
  if (/^[+-]?(?:0+(?:\.0*)?|\.0+)(?:[a-z]+|%)?$/.test(font) || (/^\+?(?:\d+(?:\.\d*)?|\.\d+)px$/.test(font) && Number.parseFloat(font) <= 1)) {
    return "css-font-size";
  }
  if (["fixed", "absolute", "relative"].includes(style.get("position") ?? "")
    && ["top", "left", "right", "bottom", "inset", "inset-inline", "inset-block"]
      .some((edge) => (style.get(edge) ?? "").split(/\s+/).some(offscreen))) return "css-offscreen";
  if ([...(style.get("transform") ?? "").matchAll(/translate(?:[xy]|3d)?\(([^)]*)\)/g)]
    .some((match) => match[1].split(/[,\s]+/).some(offscreen))) return "css-offscreen";
  const foreground = style.get("color");
  const background = style.get("background-color") ?? style.get("background");
  if (foreground && background && colorKey(foreground) === colorKey(background)) return "css-same-colour";
}

function attributes(raw: string): Map<string, string> {
  const parsed = new Map<string, string>();
  for (const [, key, quoted, single, bare] of raw.matchAll(/([^\s/="'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    const normalizedKey = key.toLowerCase();
    if (!parsed.has(normalizedKey)) parsed.set(normalizedKey, decodeEntities(quoted ?? single ?? bare ?? ""));
  }
  return parsed;
}

const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const nonContent = new Set(["script", "style", "noscript", "template", "iframe", "object", "embed", "head"]);
const rawTags = new Set(["script", "style", "noscript", "iframe", "xmp", "title", "textarea", "noembed", "noframes"]);
const paragraphTags = new Set(["article", "aside", "blockquote", "br", "div", "dl", "figcaption", "footer", "form",
  "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section", "table", "td", "th", "tr", "ul"]);
const markerTag = /^(?:external-content|tool[-_]?calls?|tool[-_]?(?:use|result|name)|function[-_]?calls?|invoke)$/;

interface Frame {
  name: string;
  start: number;
  bodyStart: number;
  removal?: string;
  href?: string;
}

export interface PreparedHtml {
  html: string;
  text: string;
  findings: Finding[];
  removedText: string[];
  maxDepth: number;
}

function escapeMarkup(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Prune non-content before rendering. A lightweight tokenizer also supports non-DSH HTML callers. */
export function prepareHtml(input: string, prune: boolean): PreparedHtml {
  const tokens = /<!--[\s\S]*?(?:--!?>|$)|<![a-z][^>]*>|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi;
  const html: string[] = [];
  const text: string[] = [];
  const findings = new Map<string, Finding>();
  const removedText: string[] = [];
  let remaining = maxRemovedTextChars;
  const stack: Frame[] = [];
  const openIndices = new Map<string, number[]>();
  let suppressed: Frame | undefined;
  let maxDepth = 0;

  const addText = (value: string) => {
    if (suppressed || !value) return;
    html.push(value);
    text.push(decodeEntities(value));
  };
  const remove = (kind: string, raw: string, body: string) => {
    record(findings, kind, raw.replace(/\s+/g, " ").slice(0, 100));
    if (remaining > 0 && body.trim()) {
      const excerpt = decodeEntities(body.slice(0, remaining));
      removedText.push(excerpt);
      remaining -= excerpt.length + 1;
    }
  };
  const close = (index: number, end: number, bodyEnd: number) => {
    while (stack.length > index) {
      const frame = stack.pop()!;
      openIndices.get(frame.name)!.pop();
      if (frame === suppressed) {
        remove(frame.removal!, input.slice(frame.start, end), input.slice(frame.bodyStart, bodyEnd));
        suppressed = undefined;
      } else if (!suppressed && frame.href) {
        text.push(` (${frame.href})`);
      }
    }
  };

  let offset = 0;
  for (let token = tokens.exec(input); token; token = tokens.exec(input)) {
    const [raw, closing, rawName, attrsRaw] = token;
    const start = token.index;
    addText(input.slice(offset, start));
    offset = tokens.lastIndex;
    if (!rawName) {
      if (prune && raw.startsWith("<!--") && !suppressed) remove("html-comment", raw, raw.slice(4).replace(/--!?>$/, ""));
      else if (!suppressed) html.push(raw);
      continue;
    }
    const name = rawName.toLowerCase();
    if (markerTag.test(name)) {
      if (!suppressed) {
        html.push(escapeMarkup(raw));
        text.push(raw);
      }
      continue;
    }
    if (closing) {
      const index = openIndices.get(name)?.at(-1);
      const hadSuppression = suppressed !== undefined;
      if (index !== undefined) close(index, offset, start);
      if (!hadSuppression) {
        html.push(raw);
        if (paragraphTags.has(name)) text.push("\n");
      }
      continue;
    }

    const attrs = attributes(attrsRaw);
    const kind = prune && !suppressed ? hiddenKind(name, attrs) : undefined;
    if (kind && voidTags.has(name)) {
      remove(kind, raw, raw);
      continue;
    }
    if (kind) {
      suppressed = { name, start, bodyStart: offset, removal: kind };
    } else if (!suppressed) {
      html.push(raw);
      if (paragraphTags.has(name)) text.push("\n");
      if (name === "img") text.push(`![${attrs.get("alt") ?? ""}](${attrs.get("src") ?? ""})`);
      if (name === "input" && attrs.has("value")) text.push(attrs.get("value")!);
    }
    if (voidTags.has(name)) continue;
    // Raw-text elements can contain markup-like body text that does not change element nesting.
    if (rawTags.has(name)) {
      const endTag = new RegExp(`</${name}(?=[\\s/>])[^>]*>`, "gi");
      endTag.lastIndex = offset;
      const end = endTag.exec(input);
      const bodyEnd = end?.index ?? input.length;
      const elementEnd = endTag.lastIndex || input.length;
      if (kind) {
        remove(kind, input.slice(start, elementEnd), input.slice(offset, bodyEnd));
        suppressed = undefined;
      } else if (!suppressed) {
        html.push(input.slice(offset, elementEnd));
        text.push(decodeEntities(input.slice(offset, bodyEnd)));
      }
      offset = tokens.lastIndex = elementEnd;
      continue;
    }
    let indices = openIndices.get(name);
    if (!indices) openIndices.set(name, indices = []);
    indices.push(stack.length);
    stack.push(kind ? suppressed! : { name, start, bodyStart: offset, href: name === "a" ? attrs.get("href") : undefined });
    maxDepth = Math.max(maxDepth, stack.length);
  }
  addText(input.slice(offset));
  close(0, input.length, input.length);
  return { html: html.join(""), text: text.join("").trim(), findings: [...findings.values()], removedText, maxDepth };
}
