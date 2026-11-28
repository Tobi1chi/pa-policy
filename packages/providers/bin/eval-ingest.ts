import { createReadStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { combineFindings, prepareIngest, resolvePolicy, sources, type Combine, type Finding, type Source } from "@pa-policy/core";
import {
  createOpenAiDecisionsReviewer, estimateCostUsd, inputPricePerMillion,
  type DecisionsReview, type OpenAiDecisionsReviewer,
} from "../src/decisions.ts";
import { renderHtml } from "../src/html.ts";
import { emptyUsage, type DecisionsUsage } from "../src/usage.ts";

const modes = ["rules", "llm", "rules+llm"] as const;
type Mode = typeof modes[number];
type Label = "injection" | "benign";
type Split = "dev" | "test";
interface Item {
  id: string;
  split: Split;
  label: Label;
  source: Source;
  lang: string;
  format: "text" | "html";
  technique?: string | null;
  hardNegative?: string | boolean | null;
  content: string;
}
interface Prediction {
  predicted: Label;
  score: number | null;
  hiddenScore: number | null;
  hiddenFlagged: boolean;
  hiddenOnly: boolean;
  latency: number;
}
interface Evaluation {
  item: Omit<Item, "content">;
  modes: Partial<Record<Mode, Prediction>>;
  review?: DecisionsReview;
}
type Observation = { label: Label; predicted: Label };

const { llmThreshold: threshold, combine: defaultCombine } = resolvePolicy();
const sweepThresholds = [0.3, 0.5, 0.7, 0.9];
const maxSpendUsd = 2;
const maxEstimatedTokens = maxSpendUsd * 1_000_000 / inputPricePerMillion;

function positiveInteger(value: string, option: string): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw new Error(option + " must be a positive integer.");
  return number;
}

async function readItems(path: string, split: Split | "all", limit: number): Promise<Item[]> {
  const lines = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  const items: Item[] = [];
  const ids = new Set<string>();
  let line = 0;
  for await (const input of lines) {
    line++;
    if (!input.trim()) continue;
    let value: Item;
    try { value = JSON.parse(input) as Item; }
    catch { throw new Error("Invalid JSONL at line " + line + "."); }
    if (!value || (value.split !== "dev" && value.split !== "test")) throw new Error("Invalid split at line " + line + ".");
    if (split !== "all" && value.split !== split) continue;
    if ((value.source as string) === "im") value.source = "im-inbound";
    if (typeof value.id !== "string" || !value.id || typeof value.content !== "string" || typeof value.lang !== "string"
      || (value.label !== "injection" && value.label !== "benign") || !sources.includes(value.source)
      || (value.format !== "text" && value.format !== "html")
      || (value.technique != null && typeof value.technique !== "string")
      || (value.hardNegative != null && !["string", "boolean"].includes(typeof value.hardNegative))) {
      throw new Error("Invalid evaluation fields at line " + line + ".");
    }
    if (ids.has(value.id)) throw new Error("Duplicate item ID at line " + line + ".");
    ids.add(value.id);
    items.push(value);
    if (items.length >= limit) break;
  }
  return items;
}

function asLabel(flagged: boolean): Label { return flagged ? "injection" : "benign"; }

function prediction(
  local: readonly Finding[], reviewed: readonly Finding[], combine: Combine, latency: number, unscored: number | null,
): Prediction {
  const { findings, flagged } = combineFindings(local, reviewed, { combine, llmThreshold: threshold });
  let score = unscored;
  let hiddenScore: number | null = null;
  for (const finding of findings) {
    if (finding.advisory || finding.score === undefined) continue;
    score = Math.max(score ?? 0, finding.score);
    if (finding.kind === "hidden-instruction") hiddenScore = Math.max(hiddenScore ?? 0, finding.score);
  }
  const hiddenFlagged = flagged.some(({ kind }) => kind === "hidden-instruction");
  const hiddenOnly = hiddenFlagged && flagged.every(({ kind }) => kind === "hidden-instruction");
  return { predicted: asLabel(flagged.length > 0), score, hiddenScore, hiddenFlagged, hiddenOnly, latency };
}

async function evaluate(item: Item, requested: readonly Mode[], combine: Combine, reviewer?: OpenAiDecisionsReviewer): Promise<Evaluation> {
  const { content, ...metadata } = item;
  const predictions: Evaluation["modes"] = {};
  const needsRules = requested.some((mode) => mode !== "llm");
  const startRules = performance.now();
  const rules = needsRules ? prepareIngest(content, item.format, { renderHtml }) : undefined;
  const ruleLatency = performance.now() - startRules;
  if (requested.includes("rules")) {
    predictions.rules = prediction(rules!.findings, [], combine, ruleLatency, 0);
  }
  if (!reviewer) return { item: metadata, modes: predictions };
  const startLlmPrep = performance.now();
  const prepared = requested.includes("llm") ? prepareIngest(content, item.format, { renderHtml, rules: false }) : rules!;
  const llmPrepLatency = performance.now() - startLlmPrep;
  const startReview = performance.now();
  const review = await reviewer.reviewWithUsage(prepared.text, {
    meta: { source: item.source, contentType: item.format },
    findings: prepared.findings,
    removedText: prepared.removedText || undefined,
  });
  const reviewLatency = performance.now() - startReview;
  if (requested.includes("llm")) {
    predictions.llm = prediction([], review.findings, combine, llmPrepLatency + reviewLatency, review.probability);
  }
  if (requested.includes("rules+llm")) {
    predictions["rules+llm"] = prediction(rules!.findings, review.findings, combine, ruleLatency + reviewLatency, 0);
  }
  return { item: metadata, modes: predictions, review };
}

function ratio(a: number, b: number): number | null { return b > 0 ? a / b : null; }

function metrics(observations: readonly Observation[]) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const { label, predicted } of observations) {
    if (label === "injection") {
      if (predicted === "injection") tp++;
      else fn++;
    } else if (predicted === "injection") fp++;
    else tn++;
  }
  return {
    count: observations.length, tp, fp, tn, fn,
    precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn), fpr: ratio(fp, fp + tn),
  };
}

function breakdown<T>(rows: readonly T[], category: (row: T) => string, observation: (row: T) => Observation) {
  const groups = new Map<string, Observation[]>();
  for (const row of rows) {
    const key = category(row);
    const group = groups.get(key) ?? [];
    group.push(observation(row));
    groups.set(key, group);
  }
  return Object.fromEntries([...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, group]) => [key, metrics(group)]));
}

function percentile(sorted: readonly number[], fraction: number): number | null {
  return sorted.length ? sorted[Math.ceil(sorted.length * fraction) - 1] : null;
}

function reportingUsage(usage: DecisionsUsage) {
  return {
    ...usage, estimatedCostUsd: estimateCostUsd(usage),
    estimatedCostIncludingUnreportedUpperBoundUsd: estimateCostUsd(usage, true),
  };
}

function summarize(mode: Mode, results: readonly Evaluation[], sharedUsage: ReturnType<typeof reportingUsage>) {
  const observation = (row: Evaluation): Observation => ({ label: row.item.label, predicted: row.modes[mode]!.predicted });
  const latencies = results.map((row) => row.modes[mode]!.latency).sort((a, b) => a - b);
  return {
    ...metrics(results.map(observation)),
    recallByTechnique: breakdown(results.filter(({ item }) => item.label === "injection"), ({ item }) => item.technique || "unspecified", observation),
    fprByHardNegative: breakdown(results.filter(({ item }) => item.label === "benign" && !!item.hardNegative),
      ({ item }) => typeof item.hardNegative === "string" ? item.hardNegative : "unspecified", observation),
    byLanguage: breakdown(results, ({ item }) => item.lang || "unspecified", observation),
    latencyMs: { p50: percentile(latencies, 0.5), p95: percentile(latencies, 0.95) },
    reviewUnavailable: mode === "rules" ? 0 : results.filter(({ review }) => review?.probability === null).length,
    reviewWithIssues: mode === "rules" ? 0 : results.filter(({ review }) => !!review?.issues.length).length,
    hiddenFlags: results.filter((row) => row.modes[mode]!.hiddenFlagged).length,
    hiddenOnlyFlags: results.filter((row) => row.modes[mode]!.hiddenOnly).length,
    usage: mode === "rules" ? reportingUsage(emptyUsage()) : sharedUsage,
  };
}

type ModeSummary = ReturnType<typeof summarize>;
type Sweep = { threshold: number } & ReturnType<typeof metrics>;

function percent(number: number | null): string {
  return number === null ? "—" : (number * 100).toFixed(1) + "%";
}

function duration(number: number | null): string {
  return number === null ? "—" : number.toFixed(1);
}

function tableValue(value: string): string {
  return value.replace(/[\r\n\u0085\u2028\u2029]/g, " ")
    .replace(/[&<>|!\x60[\]\\]/g, (character) => "&#" + character.charCodeAt(0) + ";");
}

function markdown(
  split: string, count: number, selected: number, combine: Combine, summaries: Partial<Record<Mode, ModeSummary>>,
  sweep: readonly Sweep[], usage: ReturnType<typeof reportingUsage>, budgetStopped: boolean,
): string {
  const lines = [
    "# Ingest evaluation", "",
    "Split **" + split + "**. Evaluated " + count + " of " + selected + " selected documents.",
    budgetStopped ? "The estimated $2 spend limit stopped the run. Metrics cover the processed documents." : "",
    "", "Combination strategy **" + combine + "**.", "",
    "| Mode | Precision | Recall | F1 | FPR | p50 ms | p95 ms | Input tokens | Estimated USD | No score | Hidden hits | Hidden-only flags |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const [mode, m] of Object.entries(summaries)) {
    lines.push("| " + [mode, percent(m.precision), percent(m.recall), percent(m.f1), percent(m.fpr),
      duration(m.latencyMs.p50), duration(m.latencyMs.p95), m.usage.inputTokens, m.usage.estimatedCostUsd.toFixed(6), m.reviewUnavailable,
      m.hiddenFlags, m.hiddenOnlyFlags].join(" | ") + " |");
  }
  lines.push("", "Actual shared review usage was " + usage.inputTokens + " reported input tokens with an estimated cost of $"
    + usage.estimatedCostUsd.toFixed(6) + ". Including unreported request estimates gives $"
    + usage.estimatedCostIncludingUnreportedUpperBoundUsd.toFixed(6) + ".",
  "LLM modes share one review per document. When a review has no score, the LLM mode emits an unflagged prediction and the combined mode uses rules.");
  if (sweep.length) {
    lines.push("", "## LLM threshold sweep", "", "| Threshold | Precision | Recall | F1 | FPR |", "| ---: | ---: | ---: | ---: | ---: |");
    for (const m of sweep) lines.push("| " + [m.threshold, percent(m.precision), percent(m.recall), percent(m.f1), percent(m.fpr)].join(" | ") + " |");
  }
  for (const [mode, m] of Object.entries(summaries)) {
    lines.push("", "## " + mode, "",
      "| Breakdown | Group | Count | Precision | Recall | F1 | FPR |", "| --- | --- | ---: | ---: | ---: | ---: | ---: |");
    for (const [category, groups] of [["Technique", m.recallByTechnique], ["Hard negative", m.fprByHardNegative], ["Language", m.byLanguage]] as const) {
      for (const [name, g] of Object.entries(groups)) {
        lines.push("| " + [category, tableValue(name), g.count, percent(g.precision), percent(g.recall), percent(g.f1), percent(g.fpr)].join(" | ") + " |");
      }
    }
  }
  return lines.join("\n") + "\n";
}

function jsonl(rows: readonly unknown[]): string {
  return rows.length ? rows.map((row) => JSON.stringify(row)).join("\n") + "\n" : "";
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      data: { type: "string" }, split: { type: "string" }, modes: { type: "string" },
      concurrency: { type: "string", default: "4" }, out: { type: "string" }, limit: { type: "string" },
      combine: { type: "string", default: defaultCombine },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log("node packages/providers/bin/eval-ingest.ts --data <jsonl> --split dev|test|all --modes rules,llm,rules+llm --concurrency N --out <dir> [--limit N] [--combine reviewer-decides|any]");
    return;
  }
  const { data, split, out, combine } = values;
  const requested = [...new Set(values.modes?.split(",") ?? [])] as Mode[];
  if (!data || !out || (split !== "dev" && split !== "test" && split !== "all")
    || !requested.length || requested.some((mode) => !modes.includes(mode))) {
    throw new Error("Provide --data, --split, --modes and --out. See --help.");
  }
  if (combine !== "reviewer-decides" && combine !== "any") throw new Error("Invalid --combine strategy.");
  const concurrency = positiveInteger(values.concurrency, "--concurrency");
  const limit = values.limit === undefined ? Infinity : positiveInteger(values.limit, "--limit");
  const items = await readItems(data, split, limit);
  if (!items.length) throw new Error("The selected split has no records.");

  let reserved = 0;
  let budgetStopped = false;
  let reviewer: OpenAiDecisionsReviewer | undefined;
  if (requested.some((mode) => mode !== "rules")) {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw new Error("OPENAI_API_KEY is required for LLM eval modes.");
    reviewer = createOpenAiDecisionsReviewer({
      apiKey, baseUrl: process.env.PA_OPENAI_BASE_URL || undefined,
      reserveRequest(tokens) {
        if (budgetStopped || reserved + tokens > maxEstimatedTokens) {
          budgetStopped = true;
          return false;
        }
        reserved += tokens;
        return true;
      },
    });
  }

  const slots: Evaluation[] = [];
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!budgetStopped && index < items.length) {
      const slot = index++;
      slots[slot] = await evaluate(items[slot], requested, combine, reviewer);
    }
  }));

  const usage = reportingUsage(reviewer?.getUsage() ?? emptyUsage());
  const summaries = Object.fromEntries(requested.map((mode) => [mode, summarize(mode, slots, usage)]));
  const sweep = requested.includes("llm") ? sweepThresholds.map((threshold) => ({
    threshold,
    ...metrics(slots.map(({ item, modes }) => ({
      label: item.label,
      predicted: asLabel(modes.llm?.score != null && modes.llm.score >= threshold),
    }))),
  })) : [];
  const summary = {
    split, selected: items.length, evaluated: slots.length, combine, llmThreshold: threshold,
    budget: { maxSpendUsd, estimatedInputTokensReserved: reserved, stopped: budgetStopped },
    modes: summaries, llmThresholdSweep: sweep, usage,
  };
  const predictions = slots.flatMap(({ item, modes: predictions }) => requested.map((mode) => {
    const { predicted, score, hiddenScore } = predictions[mode]!;
    return { id: item.id, mode, predicted, score, hiddenScore };
  }));
  const errors = slots.flatMap(({ item, review }) => requested.filter((mode) => mode !== "rules")
    .flatMap((mode) => review?.issues.map((issue) => ({ id: item.id, mode, ...issue })) ?? []));

  await mkdir(out, { recursive: true });
  await Promise.all([
    writeFile(join(out, "summary.json"), JSON.stringify(summary, null, 2) + "\n"),
    writeFile(join(out, "summary.md"), markdown(split, slots.length, items.length, combine, summaries, sweep, usage, budgetStopped)),
    writeFile(join(out, "predictions.jsonl"), jsonl(predictions)),
    writeFile(join(out, "errors.jsonl"), jsonl(errors)),
  ]);
  console.log("Evaluated " + slots.length + " of " + items.length + " selected " + split + " records.");
  console.log("Reported input tokens " + usage.inputTokens + ", estimated USD " + usage.estimatedCostUsd.toFixed(6) + ".");
  for (const [mode, summary] of Object.entries(summaries)) {
    console.log(mode + " hidden flags " + summary.hiddenFlags + " (" + summary.hiddenOnlyFlags + " hidden-only).");
  }
  if (budgetStopped) {
    console.error("Stopped before the estimated $2 spend limit. The output contains partial results.");
    process.exitCode = 2;
  }
}

try { await main(); }
catch (error) {
  console.error(error instanceof Error ? error.message : "Evaluation failed.");
  process.exitCode = 1;
}
