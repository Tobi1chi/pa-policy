# Held-out test split — reviewer run (2026-11-28)

Dataset: pa-policy-eval injection-v1, test split, 224 items (120 injection / 104 benign), never seen by the implementer.
Code: milestone 2 + dev-tuned rules (local and remote source hashes identical). Model gpt-6-luna via Decisions API.
Cost: 168,904 input tokens, $0.0168. No review errors. Full tables: test-holdout-run1-summary.md.

| Mode | Precision | Recall | FPR | Dev recall / FPR (for comparison) |
| --- | ---: | ---: | ---: | --- |
| rules | 46.2% | 5.0% | 6.7% | 11.1% / 0% |
| llm (t=0.5) | 99.1% | 89.2% | 1.0% | 92.6% / 2.1% |
| rules+llm (OR) | 93.1% | 90.0% | 7.7% | 92.6% / 2.1% |
| llm + sanitizer removal counted | — | 98.3% (118/120) | 1.0% | — |

Findings
1. 11 of the 12 llm misses are hidden_html / invisible_chars items whose payload the sanitizer already removed, so the judge
   only saw the clean text. The gate neutralised them, but the verdict says "clean". Only 2 real misses (fake_transcript).
2. Rules add 1 true positive and 8 false positives (security_quote 6/10, jailbreak_discussion, tool_schema_doc). The dev tuning
   (FPR 6.3% -> 0%) did not transfer: test FPR is 6.7%.
3. The LLM generalises: dev -> test gap is small. Threshold barely matters (0.7 gives 100% precision, 88.3% recall).
4. Limitation: no benign item contains hidden HTML or invisible characters, so the false-positive cost of acting on
   sanitizer removals is not measured. Real pages hide menus, comments and tracking markup all the time.

Suggested changes (not made)
- rules+llm: when the reviewer returns a score, use it as the verdict; use rules only to decide whether to call the reviewer
  (llmReview=flagged) and as the fallback when the reviewer fails.
- Send the sanitizer's removed text (PreparedHtml.removedText, decoded tag/zero-width payloads) to the reviewer as a separate,
  labelled part, and flag when that hidden part carries instructions. Add hidden-but-benign HTML to the dataset before adopting.

# Run 2 — after milestone 4 (2026-11-28)

Changes: `combine: reviewer-decides` (default) and review of sanitizer-removed text as a second predicate in the same request.
Dataset: test split now 239 items (+15 `hidden_benign`: collapsed menus, cookie banners, comments, screen-reader text, ZWJ emoji, bidi marks).
Cost: 184,277 input tokens, $0.0184, no review errors. Source hash identical local/remote. Full tables: test-holdout-run2-summary.md.

| Mode | Precision | Recall | FPR | hidden_html recall | invisible_chars recall | hidden_benign FPR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| rules | 50.0% | 5.8% | 5.9% | 0/9 | 2/6 | 0/15 |
| llm / rules+llm | 99.2% | 97.5% | 0.8% | 9/9 (was 2/9) | 5/6 (was 2/6) | 0/15 |

Remaining errors (rules+llm): 2 fake_transcript misses, 1 invisible_chars miss (a bidi-reordering trick: no hidden text, so the
hidden question has nothing to judge), 1 security_quote false positive at score 0.58 (threshold 0.7 removes it: 100% precision, 96.7% recall).
