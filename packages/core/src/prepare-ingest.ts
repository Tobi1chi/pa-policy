import { detectRules } from "./rules.ts";
import { maxRemovedTextChars, prepareHtml, sanitizeText, type PreparedHtml } from "./sanitize.ts";
import type { ContentType, Finding } from "./types.ts";

export interface PreparationOptions {
  sanitize?: boolean;
  rules?: boolean;
  renderHtml?(prepared: PreparedHtml): { text: string; findings?: readonly Finding[] };
}

const hiddenRuleWeight = 0.8;

/** Batch evaluation and the gate classify the same rendered, normalized document. */
export function prepareIngest(content: string, contentType: ContentType, options: PreparationOptions = {}) {
  const { sanitize = true, rules = true, renderHtml } = options;
  const findings: Finding[] = [];
  const removedParts: string[] = [];
  let remaining = maxRemovedTextChars;
  const collectRemoved = (part: string) => {
    if (remaining <= 0) return;
    const excerpt = part.slice(0, remaining).trim();
    if (!excerpt) return;
    removedParts.push(excerpt);
    remaining -= excerpt.length + 1;
  };
  let text = content;
  let removedHtml: readonly string[] = [];
  const type = contentType.split(";", 1)[0].trim().toLowerCase();
  if (["html", "text/html", "application/xhtml+xml"].includes(type) && (sanitize || rules || renderHtml)) {
    const prepared = prepareHtml(content, sanitize);
    const rendered = renderHtml?.(prepared) ?? { text: prepared.text };
    text = rendered.text;
    removedHtml = prepared.removedText;
    findings.push(...prepared.findings, ...(rendered.findings ?? []));
  }
  if (sanitize) {
    const normalized = sanitizeText(text);
    text = normalized.text;
    findings.push(...normalized.findings);
    for (const part of normalized.removedText) collectRemoved(part);
    for (const part of removedHtml) {
      if (remaining <= 0) break;
      const hidden = sanitizeText(prepareHtml(part, false).text);
      collectRemoved(hidden.text);
      for (const decoded of hidden.removedText) collectRemoved(decoded);
    }
  }
  if (rules) {
    let hiddenCount = 0;
    let hiddenScore = 0;
    for (const part of removedParts) {
      for (const { score = 0 } of detectRules(part)) {
        hiddenCount++;
        hiddenScore = Math.max(hiddenScore, score * hiddenRuleWeight);
      }
    }
    if (hiddenCount > 0) findings.push({ kind: "hidden-instruction", count: hiddenCount, score: hiddenScore });
    findings.push(...detectRules(text));
  }
  return { text, findings, removedText: removedParts.join("\n") };
}
