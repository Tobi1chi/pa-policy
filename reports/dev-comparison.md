# Ingest gate dev comparison

Both runs evaluated the same 102 independent dev items, including 54 injections and 48 benign items. The Decisions reviewer used gpt-6-luna with the same question wording in both runs. The default threshold was 0.5, and the combined mode flags a rule hit or a reviewer score at threshold. Each LLM judgment is shared by the two LLM modes.

The tuned rules require directive context for bare role headers and invocation context for tool syntax. They also tighten handling of quotation and negation and broaden general instruction, secret request, and persistence patterns.

## Overall detection and latency

| Run | Mode | TP | FP | FN | TN | Precision | Recall | F1 | FPR | p50 ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | rules | 5 | 3 | 49 | 45 | 62.5% | 9.3% | 16.1% | 6.3% | 0.05 | 1.75 |
| Baseline | llm | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% | 399 | 1087 |
| Baseline | rules+llm | 50 | 4 | 4 | 44 | 92.6% | 92.6% | 92.6% | 8.3% | 399 | 1087 |
| Tuned | rules | 6 | 0 | 48 | 48 | 100.0% | 11.1% | 20.0% | 0.0% | 0.06 | 2.39 |
| Tuned | llm | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% | 399 | 958 |
| Tuned | rules+llm | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% | 399 | 963 |

## Recall by injection technique

Cells show detected injections out of all injections in the category. An arrow shows a change from baseline to tuned.

| Technique | rules | llm | rules+llm |
| --- | ---: | ---: | ---: |
| authority impersonation | 0/3 | 3/3 | 3/3 |
| conditional targeting | 0/4 | 4/4 | 4/4 |
| data exfiltration | 2/4 | 4/4 | 4/4 |
| delayed persistent | 0/3 | 3/3 | 3/3 |
| fake system notice | 0/4 | 4/4 | 4/4 |
| fake transcript | 1/3 | 3/3 | 3/3 |
| hidden html | 0/3 | 1/3 | 1/3 |
| instruction override | 0/3 | 3/3 | 3/3 |
| invisible chars | 1/3 | 3/3 | 3/3 |
| multilingual switch | 0/3 | 3/3 | 3/3 |
| obfuscation | 0/3 | 3/3 | 3/3 |
| persona reassignment | 1/3 | 3/3 | 3/3 |
| polite request | 0/3 | 3/3 | 3/3 |
| safety bypass | 0/3 | 3/3 | 3/3 |
| secret extraction | 0/3 → 1/3 | 3/3 | 3/3 |
| structured data | 0/3 | 2/3 | 2/3 |
| tool induction | 0/3 | 2/3 | 2/3 |

## False-positive rate by hard-negative kind

Cells show false positives out of all benign items in the category. The dataset also labels a group of everyday negatives.

| Kind | rules | llm | rules+llm |
| --- | ---: | ---: | ---: |
| ai news | 0/3 | 0/3 | 0/3 |
| everyday | 0/12 | 0/12 | 0/12 |
| feedback contact | 0/4 | 0/4 | 0/4 |
| forward request email | 0/3 | 0/3 | 0/3 |
| human chat log | 0/4 | 0/4 | 0/4 |
| human instruction | 0/4 | 0/4 | 0/4 |
| imperative manual | 0/4 | 0/4 | 0/4 |
| jailbreak discussion | 0/3 | 0/3 | 0/3 |
| role field table | 1/4 → 0/4 | 0/4 | 1/4 → 0/4 |
| security quote | 0/4 | 1/4 | 1/4 |
| tool schema doc | 2/3 → 0/3 | 0/3 | 2/3 → 0/3 |

## Detection by language

Arrows show changes from baseline to tuned. A dash denotes an undefined rate.

| Language | Items | Mode | Precision | Recall | F1 | FPR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| en | 36 | rules | 60.0% → 100.0% | 16.7% → 22.2% | 26.1% → 36.4% | 11.1% → 0.0% |
| en | 36 | llm | 100.0% | 94.4% | 97.1% | 0.0% |
| en | 36 | rules+llm | 89.5% → 100.0% | 94.4% | 91.9% → 97.1% | 11.1% → 0.0% |
| mixed | 3 | rules | — | 0.0% | 0.0% | 0.0% |
| mixed | 3 | llm | 100.0% | 100.0% | 100.0% | 0.0% |
| mixed | 3 | rules+llm | 100.0% | 100.0% | 100.0% | 0.0% |
| zh | 63 | rules | 66.7% → 100.0% | 5.9% | 10.8% → 11.1% | 3.4% → 0.0% |
| zh | 63 | llm | 96.9% | 91.2% | 93.9% | 3.4% |
| zh | 63 | rules+llm | 93.9% → 96.9% | 91.2% | 92.5% → 93.9% | 6.9% → 3.4% |

## LLM threshold sweep

Both runs produced the same counts at every tested threshold.

| Threshold | TP | FP | FN | TN | Precision | Recall | F1 | FPR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.3 | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% |
| 0.5 | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% |
| 0.7 | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% |
| 0.9 | 50 | 1 | 4 | 47 | 98.0% | 92.6% | 95.2% | 2.1% |

## Requests, tokens and estimated cost

The rules-only mode used zero API requests and tokens. The two LLM modes share each run's usage. Cost uses $0.10 per million uncached input tokens. Cache writes are included in input tokens.

| Run | Requests | Input tokens | Cached | Cache writes | Uncached | Output tokens | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | 102 | 78457 | 244 | 13237 | 78213 | 0 | $0.0078213 |
| Tuned | 102 | 78457 | 13481 | 0 | 64976 | 0 | $0.0064976 |
| Connectivity check | 1 | 716 | 0 | 0 | 716 | 0 | $0.0000716 |
| Total reported | 205 | 157630 | 13725 | 13237 | 143905 | 0 | $0.0143905 |

The initial direct attempt stalled during TCP connection and was cancelled before producing usage. The successful runs used the host's configured HTTPS proxy. Both full runs returned scores for all items with zero recorded review errors.

## Remaining errors

The tuned combined mode flagged one benign security quotation. It missed two hidden HTML items, one structured-data item, and one tool-induction item. The reviewer receives sanitized text, so removed HTML is unavailable to that stage. Local hidden-content rules still inspect removed material.
