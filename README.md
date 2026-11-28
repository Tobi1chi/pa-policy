# pa-policy

Milestone 1 is an ingest gate for external content. The core resolves the policy, inspects content, and writes an audit record. The DSH 0.2.2-rc.5 adapter exposes `pa_read`, gates the built-in `web_search` result, and publishes `ctx.paPolicy.inspect` for other PA modules.

## DSH configuration

Apply [the Cordis patch](packages/dsh/cordis.patch.yml) after the DSH base profile. It disables the built-in `web_fetch` tool and keeps DSH's web providers and search tool. In a custom profile, set `fetch: false` on the existing `tool-web` config and add the PA plugin entry. DSH's loader replaces a patched entry's entire `config` object.

| Level | Hidden-content removal and wrapper | Detector | Flag handling | URL provenance | Session taint |
| --- | --- | --- | --- | --- | --- |
| off | Off | None | — | Off | Off |
| relaxed (default) | On | Rules | Mark | Off | Off |
| standard | On | Rules + Decisions reviewer when configured | Redact | Ask on long params | Log |
| strict | On | Rules + model and LLM ports | Quarantine at threshold, redact below it | Ask on unknown URL | Ask on network-like bash |

Set `level` or `PA_POLICY_LEVEL` to select a preset. Explicit fields override it. The default sources are `web`, `search`, `watch`, `browser`, and `im-inbound`. Private-network hostname and address checks default to on in relaxed, standard, and strict. The defaults for `quarantineScore` and `urlParamThreshold` are 0.8 and 64 URL query/fragment characters. URLs supplied by the user and returned by search are known within the current session. A `trustedDomains` entry covers its exact host and subdomains.

DSH routes `ask` through its approval service. A profile that uses approval prompts needs an active approval answerer. Session taint is a heuristic for common network commands.

## Other sources

In a Cordis plugin, inject `paPolicy` and use its configured inspector before handing external text to the model.

```ts
const result = await ctx.paPolicy.inspect(diff, {
  source: "watch",
  url,
  contentType: "text",
  sessionId,
});
return result.content;
```

Use real session IDs to share taint state across sources in DSH. The DSH package also exports a standalone `inspect` with default settings and `createInspector` for explicit configuration. Vendor-independent callers can use `createIngestGate({ auditDir, ...config }, { model, llm })` from `@pa-policy/core`. Omitted model and LLM ports produce findings and leave rule detection active.

## Decisions reviewer

Set `OPENAI_API_KEY` to enable the Decisions reviewer. The optional `PA_OPENAI_BASE_URL` sets the API base (for example, a trusted proxy ending in /v1).
Standard selects `rules+llm` when a reviewer is configured. The default relaxed preset uses local rules without API calls. Strict keeps the optional model and reviewer stages.

For LLM-enabled presets, `combine: reviewer-decides` is the default. With a scored review, rule findings remain in the result and audit as `advisory: true`. Rules determine the fallback verdict when a review is unavailable. Set `combine: any` to flag either a rules hit or a reviewer hit. Set `llmReview: flagged` to review rule hits and sources in `llmReviewSources`. The default `llmReview` is `all`, and the default `llmThreshold` is 0.5.

The reviewer scores sanitized, rendered text in overlapping chunks. When sanitization extracts removed text, the reviewer gets up to 4,000 characters of separate evidence, including hidden HTML text and decoded printable Unicode tags. A dedicated question scores that evidence in the same request. Threshold hits appear as `hidden-instruction`. Rule fallback also checks the removed text, with lower scores for hidden hits. The tool response includes sanitized visible text and labels for the findings that determine the verdict.

## Independent evaluation

```sh
node packages/providers/bin/eval-ingest.ts --data /path/to/dev.jsonl --split dev --modes rules,llm,rules+llm --concurrency 4 --out results
```

Use `--split test` on the held-out dataset, or `--split all` for both splits. `--limit` applies after split filtering. The CLI writes `summary.json`, `summary.md`, `predictions.jsonl`, and `errors.jsonl`. Both LLM modes share each Decisions review. Use `--combine any` to evaluate OR combination. Predictions include `hiddenScore` when scored, and each mode reports how many flags use hidden evidence and how many rely on it alone. The LLM threshold sweep includes visible and hidden scores.
The run reserves an input-token estimate for each request and retry and stops before the estimated $2 budget. Usage reports distinguish measured tokens and estimates for attempts that returned no usage. The earlier in-repo fixtures are regression inputs. Use independent evaluation results when reporting detection quality.

## Audit and scope

The audit is on at every level. Directory priority is `auditDir`, `PA_POLICY_AUDIT_DIR`, `$PA_DATA_DIR/pa-policy`, then `$DSH_HOME/pa-policy` (DSH home defaults to `~/.dsh`). JSONL records contain finding summaries and the original text's SHA-256. URLs in the audit have credentials, query and fragment removed. Quarantine stores original text separately in `quarantine/<sha256>.txt`. Forward only `result.content` to the model.

Private-network checks apply to URL literals and hostnames before fetch and to the final URL before release. DNS resolution, connection-time address policy, and redirects belong to the selected DSH web provider. The sanitizer covers inline HTML styles and text controls. Watch, browser and IM producers need to call the inspector at their own model-facing boundary.

Run `node --test packages/core/test/*.test.ts` for the dependency-free core tests. With workspace dependencies installed, run `npm test` and `npm run typecheck`. The adapter smoke uses the real DSH tools pipeline with fake web and approval services.
