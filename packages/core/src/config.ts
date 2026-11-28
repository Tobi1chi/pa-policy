export const sources = ["web", "search", "watch", "browser", "im-inbound"] as const;
export type Source = typeof sources[number];
export type Level = "off" | "relaxed" | "standard" | "strict";
export type Detector = "none" | "rules" | "rules+model" | "rules+llm" | "rules+model+llm";
export type LlmReview = "all" | "flagged";
export type Combine = "reviewer-decides" | "any";
export type OnFlag = "mark" | "redact" | "quarantine";
export type UrlProvenance = "off" | "ask-on-params" | "ask-unknown";
export type Taint = "off" | "warn" | "ask-bash-network";

export interface Policy {
  level: Level;
  sources: readonly Source[];
  sanitizeHidden: boolean;
  wrapUntrusted: boolean;
  detector: Detector;
  combine: Combine;
  llmReview: LlmReview;
  llmReviewSources: readonly Source[];
  llmThreshold: number;
  onFlag: OnFlag;
  quarantineScore: number;
  blockPrivateNetwork: boolean;
  urlProvenance: UrlProvenance;
  urlParamThreshold: number;
  taint: Taint;
  trustedDomains: readonly string[];
  audit: true;
}

export interface PolicyConfig extends Partial<Policy> {
  auditDir?: string;
}

type Preset = Pick<Policy, "sanitizeHidden" | "wrapUntrusted" | "detector" | "onFlag"
  | "blockPrivateNetwork" | "urlProvenance" | "taint">;

const relaxed: Preset = {
  sanitizeHidden: true,
  wrapUntrusted: true,
  detector: "rules",
  onFlag: "mark",
  blockPrivateNetwork: true,
  urlProvenance: "off",
  taint: "off",
};

const presets: Record<Level, Preset> = {
  off: { ...relaxed, sanitizeHidden: false, wrapUntrusted: false, detector: "none", blockPrivateNetwork: false },
  relaxed,
  standard: { ...relaxed, detector: "rules+model", onFlag: "redact", urlProvenance: "ask-on-params", taint: "warn" },
  strict: { ...relaxed, detector: "rules+model+llm", onFlag: "quarantine", urlProvenance: "ask-unknown", taint: "ask-bash-network" },
};

export function resolvePolicy(config: PolicyConfig = {}, hasLlmReviewer = false): Readonly<Policy> {
  const level = config.level ?? "relaxed";
  const preset = presets[level];
  const llmThreshold = config.llmThreshold ?? 0.5;
  const quarantineScore = config.quarantineScore ?? 0.8;
  const urlParamThreshold = config.urlParamThreshold ?? 64;
  if (!Number.isFinite(llmThreshold) || llmThreshold < 0 || llmThreshold > 1) {
    throw new RangeError("llmThreshold must be in [0, 1]");
  }
  if (!Number.isFinite(quarantineScore) || quarantineScore < 0 || quarantineScore > 1) {
    throw new RangeError("quarantineScore must be in [0, 1]");
  }
  if (!Number.isSafeInteger(urlParamThreshold) || urlParamThreshold < 0) {
    throw new RangeError("urlParamThreshold must be a non-negative integer");
  }
  return Object.freeze({
    level,
    sources: Object.freeze([...(config.sources ?? sources)]),
    sanitizeHidden: config.sanitizeHidden ?? preset.sanitizeHidden,
    wrapUntrusted: config.wrapUntrusted ?? preset.wrapUntrusted,
    detector: config.detector ?? (level === "standard" && hasLlmReviewer ? "rules+llm" : preset.detector),
    combine: config.combine ?? "reviewer-decides",
    llmReview: config.llmReview ?? "all",
    llmReviewSources: Object.freeze([...(config.llmReviewSources ?? [])]),
    llmThreshold,
    onFlag: config.onFlag ?? preset.onFlag,
    quarantineScore,
    blockPrivateNetwork: config.blockPrivateNetwork ?? preset.blockPrivateNetwork,
    urlProvenance: config.urlProvenance ?? preset.urlProvenance,
    urlParamThreshold,
    taint: config.taint ?? preset.taint,
    trustedDomains: Object.freeze([...(config.trustedDomains ?? [])]),
    audit: true,
  });
}
