import { AuditLog, contentHash } from "./audit.ts";
import { combineFindings } from "./combine.ts";
import { resolvePolicy, type PolicyConfig } from "./config.ts";
import { prepareIngest, type PreparationOptions } from "./prepare-ingest.ts";
import type { AuditVerdict, Finding, IngestMeta, IngestResult, LlmReviewerPort, ModelDetectorPort, Verdict } from "./types.ts";

export interface IngestOptions {
  model?: ModelDetectorPort;
  llm?: LlmReviewerPort;
  renderHtml?: PreparationOptions["renderHtml"];
}

function redact(text: string, flagged: readonly Finding[]): string {
  const spans = flagged.flatMap(({ kind, span }) => span ? [{ ...span, kind }] : []);
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: typeof spans = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last && span.start < last.end) last.end = Math.max(last.end, span.end);
    else merged.push(span);
  }

  let offset = 0;
  const output: string[] = [];
  for (const { start, end, kind } of merged) {
    output.push(text.slice(offset, start), `[已移除疑似指令：${kind}]`);
    offset = end;
  }
  output.push(text.slice(offset));
  return output.join("");
}

const markupEscapes: Record<string, string> = { "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;", "\n": "&#10;", "\r": "&#13;" };

export function wrapContent(text: string, meta: Pick<IngestMeta, "source" | "url">, verdict: Verdict): string {
  const url = (meta.url ?? "").replace(/[&"<>\n\r]/g, (char) => markupEscapes[char]);
  const escaped = text.replace(/<(?=\s*\/?\s*external-content\b)/giu, "&lt;");
  return `<external-content source="${meta.source}" url="${url}" trust="untrusted" verdict="${verdict}">\n${escaped}\n</external-content>`;
}

function findingSummary(findings: readonly Finding[]): string {
  const counts = new Map<string, number>();
  for (const { kind, count } of findings) counts.set(kind, (counts.get(kind) ?? 0) + count);
  return [...counts].map(([kind, count]) => `${kind} ×${count}`).join(", ");
}

function portFindings(findings: readonly Finding[], length: number): Finding[] {
  // Advisory ports may be remote. Only stable labels and valid indices reach annotations.
  return findings.filter(({ kind, count, score }) =>
    /^[a-z][a-z0-9-]{0,63}$/.test(kind) && Number.isSafeInteger(count) && count > 0
    && (score === undefined || (typeof score === "number" && score >= 0 && score <= 1)),
  ).map(({ kind, count, score, span }) => ({
    kind, count, score,
    ...(span && Number.isInteger(span.start) && Number.isInteger(span.end)
      && span.start >= 0 && span.start < span.end && span.end <= length ? { span } : {}),
  }));
}

export function createIngestGate(config: PolicyConfig & { auditDir: string }, options: IngestOptions = {}) {
  const policy = resolvePolicy(config, options.llm !== undefined);
  const audit = new AuditLog(config.auditDir);
  const emptyHash = contentHash("");

  async function recordOutcome(meta: Pick<IngestMeta, "sessionId" | "source" | "url">,
    verdict: Extract<AuditVerdict, "blocked" | "approval-required" | "fetch-error">, kind: string): Promise<void> {
    await audit.append(meta, policy.level, verdict, [{ kind, count: 1 }], emptyHash);
  }

  async function inspect(content: string, meta: IngestMeta): Promise<IngestResult> {
    const active = policy.sources.includes(meta.source);
    const sanitize = active && policy.sanitizeHidden;
    const detect = active && policy.detector !== "none";
    const wrap = active && policy.wrapUntrusted;
    const sha256 = contentHash(content);
    const prepared = prepareIngest(content, meta.contentType, { sanitize, rules: detect, renderHtml: options.renderHtml });
    const localFindings = prepared.findings;
    let text = prepared.text;
    const hasExternalText = text.trim().length > 0 && !localFindings.some(({ kind }) => kind === "html-conversion-omitted");
    const rulesFlagged = localFindings.some(({ score }) => (score ?? 0) > 0);

    if (detect && (policy.detector === "rules+model" || policy.detector === "rules+model+llm")) {
      if (options.model) {
        const detected = await options.model.detect(text, { meta, findings: [...localFindings] });
        localFindings.push(...portFindings(detected, text.length));
      } else localFindings.push({ kind: "model-detector-unavailable", count: 1 });
    }
    let reviewed: Finding[] = [];
    const usesLlm = policy.detector === "rules+llm" || policy.detector === "rules+model+llm";
    const review = policy.llmReview === "all" || rulesFlagged || policy.llmReviewSources.includes(meta.source);
    if (detect && usesLlm && review) {
      if (options.llm) {
        try {
          reviewed = portFindings(await options.llm.review(text, {
            meta, findings: [...localFindings], removedText: prepared.removedText || undefined,
          }), text.length);
        } catch {
          reviewed = [{ kind: "llm-reviewer-error", count: 1 }];
        }
      } else reviewed = [{ kind: "llm-reviewer-unavailable", count: 1 }];
    }

    const { findings, flagged } = combineFindings(localFindings, reviewed, policy);
    const score = flagged.reduce((max, finding) => Math.max(max, finding.score!), 0);
    let verdict: Verdict = sanitize || detect || wrap ? "clean" : "bypassed";
    const quarantine = flagged.length > 0 && policy.onFlag === "quarantine" && score >= policy.quarantineScore;
    if (quarantine) {
      verdict = "quarantined";
      text = `[外部内容已隔离] ${findingSummary(flagged)}`;
    } else if (flagged.length > 0) {
      if (policy.onFlag === "mark") {
        verdict = "marked";
      } else {
        verdict = "redacted";
        text = redact(text, flagged);
      }
      text = `[疑似外部指令] ${findingSummary(flagged)}\n${text}`;
    }

    await audit.append(meta, policy.level, verdict, findings, sha256, quarantine ? content : undefined);
    return {
      content: wrap ? wrapContent(text, meta, verdict) : text,
      verdict, score,
      findings: quarantine ? findings.map(({ sample: _sample, ...finding }) => finding) : findings,
      sha256,
      untrustedReturned: !quarantine && hasExternalText,
    };
  }

  return { inspect, policy, recordOutcome };
}

export type IngestGate = ReturnType<typeof createIngestGate>;
