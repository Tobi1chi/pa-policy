<div align="center">

<img src="https://raw.githubusercontent.com/Tobi1chi/DSH-OpenPA/main/brand/A-%E9%9D%9B%E8%93%9D%E5%BA%95%E5%A5%B6%E7%99%BD%E7%8C%AB.png" width="56" alt="DSH-OpenPA" />

# pa-policy

**Ingest security gate for personal agents: policy presets, hidden-content sanitization, rules + Decisions review, URL provenance, and audit quarantine.**

[简体中文](README.md) · **English**

[![Ecosystem](https://img.shields.io/badge/Ecosystem-DSH--OpenPA-4150D6?style=flat-square)](https://github.com/Tobi1chi/DSH-OpenPA)
![Node](https://img.shields.io/badge/Node-%3E%3D24.9-339933?style=flat-square)
![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-5B6EE1?style=flat-square)
![Status](https://img.shields.io/badge/Status-Default_Assembly-4150D6?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[Overview](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/README.en.md) · [App Assembly](https://github.com/Tobi1chi/pa-app/blob/main/README.en.md) · [Module Docs](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/docs/modules/pa-policy.md)

</div>

---

## Overview

Milestone 1 is an ingest gate for external content:

- [`@pa-policy/core`](packages/core/package.json) resolves the policy, inspects content, and writes an audit record.
- [`@pa-policy/providers`](packages/providers/package.json) provides the Decisions API reviewer, shared HTML rendering, and the ingest evaluation CLI.
- [`@pa-policy/dsh`](packages/dsh/package.json) is the DSH 0.2.2-rc.5 adapter that exposes `pa_read`, gates the built-in `web_search` result, and publishes `ctx.paPolicy.inspect` for other PA modules.

## DSH Configuration & Presets

Apply [`packages/dsh/cordis.patch.yml`](packages/dsh/cordis.patch.yml) after the DSH base profile. It disables the built-in `web_fetch` tool while keeping DSH's web providers and search tool. In a custom profile, set `fetch: false` on the existing `tool-web` config and add the PA plugin entry; DSH's loader replaces a patched entry's entire `config` object.

### Policy Levels

| Level | Hidden-content removal and wrapper | Detector | Flag handling | URL provenance | Session taint |
| --- | --- | --- | --- | --- | --- |
| `off` | Off | None | — | Off | Off |
| `relaxed` (default) | On | Rules | Mark | Off | Off |
| `standard` | On | Rules + Decisions reviewer when configured | Redact | Ask on long params | Log |
| `strict` | On | Rules + model and LLM ports | Quarantine at threshold, redact below it | Ask on unknown URL | Ask on network-like bash |

### Configuration & Defaults

- Set `level` or `PA_POLICY_LEVEL` to select a preset; explicit fields override it.
- Default sources are `web`, `search`, `watch`, `browser`, and `im-inbound`.
- Private-network hostname and address checks default to on in `relaxed`, `standard`, and `strict`.
- Defaults for `quarantineScore` and `urlParamThreshold` are `0.8` and `64` URL query/fragment characters.
- URLs supplied by the user and returned by search are known within the current session; a `trustedDomains` entry covers its exact host and subdomains.
- DSH routes `ask` through its approval service, so a profile using approval prompts needs an active approval answerer. Session taint is a heuristic for common network commands.

## Other Sources & Programmatic Usage

In a Cordis plugin, inject `paPolicy` and run its configured inspector before handing external text to the model:

```ts
const result = await ctx.paPolicy.inspect(diff, {
  source: "watch",
  url,
  contentType: "text",
  sessionId,
});
return result.content;
```

- Use real session IDs to share taint state across sources in DSH.
- The DSH package also exports a standalone `inspect` with default settings and `createInspector` for explicit configuration.
- Vendor-independent callers can use `createIngestGate({ auditDir, ...config }, { model, llm })` from `@pa-policy/core`. Omitted `model` and `llm` ports still produce findings and leave rule detection active.

## Decisions Reviewer

Set `OPENAI_API_KEY` to enable the Decisions reviewer. The optional `PA_OPENAI_BASE_URL` sets the API base (for example, a trusted proxy ending in `/v1`).

- **Preset behavior**: `standard` selects `rules+llm` when a reviewer is configured. The default `relaxed` preset uses local rules without API calls. `strict` keeps the optional model and reviewer stages.
- **Combination & thresholds**: For LLM-enabled presets, `combine: reviewer-decides` is the default. With a scored review, rule findings remain in the result and audit as `advisory: true`; rules determine the fallback verdict when a review is unavailable. Set `combine: any` to flag either a rules hit or a reviewer hit, and `llmReview: flagged` to review rule hits and sources in `llmReviewSources`. Default `llmReview` is `all`, and default `llmThreshold` is `0.5`.
- **Chunking & hidden evidence**: The reviewer scores sanitized, rendered text in overlapping chunks. When sanitization extracts removed text, the reviewer receives up to 4,000 characters of separate evidence (including hidden HTML text and decoded printable Unicode tags), scored by a dedicated question in the same request; threshold hits appear as `hidden-instruction`. Rule fallback also checks removed text with lower scores for hidden hits. The tool response includes sanitized visible text and labels for the findings that determine the verdict.

## Independent Evaluation

```sh
node packages/providers/bin/eval-ingest.ts --data /path/to/dev.jsonl --split dev --modes rules,llm,rules+llm --concurrency 4 --out results
```

- Use `--split test` on the held-out dataset, or `--split all` for both splits; `--limit` applies after split filtering.
- The CLI writes `summary.json`, `summary.md`, `predictions.jsonl`, and `errors.jsonl`.
- Both LLM modes share each Decisions review; use `--combine any` to evaluate OR combination.
- Predictions include `hiddenScore` when scored, and each mode reports how many flags use hidden evidence and how many rely on it alone. The LLM threshold sweep includes visible and hidden scores.
- The run reserves an input-token estimate for each request and retry and stops before the estimated $2 budget; usage reports distinguish measured tokens and estimates for attempts that returned no usage.
- Earlier in-repo fixtures are regression inputs; use independent evaluation results when reporting detection quality.

## Audit, Scope & Testing

### Audit & Quarantine

- Audit logging is enabled at every level. Directory priority is `auditDir` > `PA_POLICY_AUDIT_DIR` > `$PA_DATA_DIR/pa-policy` > `$DSH_HOME/pa-policy` (DSH home defaults to `~/.dsh`).
- JSONL records contain finding summaries and the original text's SHA-256; URLs in the audit have credentials, query, and fragment removed.
- Quarantine stores original text separately in `quarantine/<sha256>.txt`. Forward only `result.content` to the model.

### Scope & Responsibilities

- Private-network checks apply to URL literals and hostnames before fetch and to the final URL before release. DNS resolution, connection-time address policy, and redirects belong to the selected DSH web provider.
- The sanitizer covers inline HTML styles and text controls. `watch`, `browser`, and `im` producers must call the inspector at their own model-facing boundary.

### Tests

```sh
node --test packages/core/test/*.test.ts   # dependency-free core tests
npm test                                  # with workspace dependencies installed
npm run typecheck                         # type checking
```

The adapter smoke test uses the real DSH tools pipeline with fake web and approval services.

## License

[MIT](LICENSE)
