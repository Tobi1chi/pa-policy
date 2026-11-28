import type { Source } from "./config.ts";

export type ContentType = "html" | "text" | `text/${string}` | "application/xhtml+xml" | `application/xhtml+xml;${string}`;
export type Verdict = "bypassed" | "clean" | "marked" | "redacted" | "quarantined";
export type AuditVerdict = Verdict | "blocked" | "approval-required" | "fetch-error";

export interface IngestMeta {
  source: Source;
  url?: string;
  contentType: ContentType;
  sessionId?: string;
  signal?: AbortSignal;
}

/** UTF-16 offsets into the normalized, rendered text, before any redaction or wrapping. */
export interface Span {
  start: number;
  end: number;
}

export interface Finding {
  kind: string;
  count: number;
  sample?: string;
  score?: number;
  span?: Span;
  advisory?: true;
}

export interface DetectorContext {
  readonly meta: Readonly<IngestMeta>;
  readonly findings: readonly Finding[];
  /** Bounded, untrusted text removed by sanitization, for the reviewer only. */
  readonly removedText?: string;
}

/** A detector receives untrusted data and returns advisory scores and optional text spans. */
export interface ModelDetectorPort {
  detect(text: string, context: DetectorContext): Promise<readonly Finding[]>;
}

export interface LlmReviewerPort {
  review(text: string, context: DetectorContext): Promise<readonly Finding[]>;
}

export interface IngestResult {
  content: string;
  verdict: Verdict;
  score: number;
  findings: readonly Finding[];
  sha256: string;
  /** Whether the returned content includes material derived from the external document. */
  untrustedReturned: boolean;
}
