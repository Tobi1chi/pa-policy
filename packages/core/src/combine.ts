import type { Policy } from "./config.ts";
import type { Finding } from "./types.ts";

export function combineFindings(
  local: readonly Finding[], reviewed: readonly Finding[], policy: Pick<Policy, "combine" | "llmThreshold">,
) {
  // A zero probability is a decision; refusal and transport findings have no score.
  const reviewerDecides = policy.combine === "reviewer-decides" && reviewed.some(({ score }) => score !== undefined);
  const localFindings = reviewerDecides
    ? local.map((finding) => finding.score === undefined ? finding : { ...finding, advisory: true as const })
    : local;
  const flagged = [
    ...localFindings.filter(({ score, advisory }) => (score ?? 0) > 0 && !advisory),
    ...reviewed.filter(({ score }) => score !== undefined && score >= policy.llmThreshold),
  ];
  return { findings: [...localFindings, ...reviewed], flagged };
}
