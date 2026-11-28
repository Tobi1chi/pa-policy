export const inputPricePerMillion = 0.10;

export interface DecisionsUsage {
  inputTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  requests: number;
  unreportedInputTokensUpperBound: number;
}

export function emptyUsage(): DecisionsUsage {
  return { inputTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 0, requests: 0, unreportedInputTokensUpperBound: 0 };
}

export function decisionsUsage(raw: unknown): DecisionsUsage | undefined {
  const value = raw as {
    input_tokens?: unknown;
    input_tokens_details?: { cached_tokens?: unknown; cache_write_tokens?: unknown };
    output_tokens?: unknown;
  } | undefined;
  const tokenCount = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const inputTokens = tokenCount(value?.input_tokens);
  if (inputTokens === undefined) return;
  return {
    ...emptyUsage(),
    inputTokens,
    cachedTokens: Math.min(inputTokens, tokenCount(value?.input_tokens_details?.cached_tokens) ?? 0),
    cacheWriteTokens: tokenCount(value?.input_tokens_details?.cache_write_tokens) ?? 0,
    outputTokens: tokenCount(value?.output_tokens) ?? 0,
  };
}

/** Cost estimated at the supplied price for uncached input; cache writes are already in input_tokens. */
export function estimateCostUsd(usage: DecisionsUsage, includeUnreported = false): number {
  const unreported = includeUnreported ? usage.unreportedInputTokensUpperBound : 0;
  return (usage.inputTokens - usage.cachedTokens + unreported) * inputPricePerMillion / 1_000_000;
}
