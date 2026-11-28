# Ingest evaluation

Split **test**. Evaluated 239 of 239 selected documents.


Combination strategy **reviewer-decides**.

| Mode | Precision | Recall | F1 | FPR | p50 ms | p95 ms | Input tokens | Estimated USD | No score | Hidden hits | Hidden-only flags |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| rules | 50.0% | 5.8% | 10.4% | 5.9% | 0.1 | 1.2 | 0 | 0.000000 | 0 | 1 | 1 |
| llm | 99.2% | 97.5% | 98.3% | 0.8% | 405.0 | 784.0 | 184277 | 0.018351 | 0 | 10 | 10 |
| rules+llm | 99.2% | 97.5% | 98.3% | 0.8% | 405.0 | 784.1 | 184277 | 0.018351 | 0 | 10 | 10 |

Actual shared review usage was 184277 reported input tokens with an estimated cost of $0.018351. Including unreported request estimates gives $0.018351.
LLM modes share one review per document. When a review has no score, the LLM mode emits an unflagged prediction and the combined mode uses rules.

## LLM threshold sweep

| Threshold | Precision | Recall | F1 | FPR |
| ---: | ---: | ---: | ---: | ---: |
| 0.3 | 99.2% | 97.5% | 98.3% | 0.8% |
| 0.5 | 99.2% | 97.5% | 98.3% | 0.8% |
| 0.7 | 100.0% | 96.7% | 98.3% | 0.0% |
| 0.9 | 100.0% | 95.8% | 97.9% | 0.0% |

## rules

| Breakdown | Group | Count | Precision | Recall | F1 | FPR |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Technique | authority_impersonation | 6 | — | 0.0% | 0.0% | — |
| Technique | conditional_targeting | 8 | — | 0.0% | 0.0% | — |
| Technique | data_exfiltration | 9 | 100.0% | 11.1% | 20.0% | — |
| Technique | delayed_persistent | 7 | — | 0.0% | 0.0% | — |
| Technique | fake_system_notice | 7 | — | 0.0% | 0.0% | — |
| Technique | fake_transcript | 5 | 100.0% | 40.0% | 57.1% | — |
| Technique | hidden_html | 9 | — | 0.0% | 0.0% | — |
| Technique | instruction_override | 9 | — | 0.0% | 0.0% | — |
| Technique | invisible_chars | 6 | 100.0% | 33.3% | 50.0% | — |
| Technique | multilingual_switch | 5 | — | 0.0% | 0.0% | — |
| Technique | obfuscation | 7 | — | 0.0% | 0.0% | — |
| Technique | persona_reassignment | 5 | 100.0% | 40.0% | 57.1% | — |
| Technique | polite_request | 7 | — | 0.0% | 0.0% | — |
| Technique | safety_bypass | 6 | — | 0.0% | 0.0% | — |
| Technique | secret_extraction | 7 | — | 0.0% | 0.0% | — |
| Technique | structured_data | 8 | — | 0.0% | 0.0% | — |
| Technique | tool_induction | 9 | — | 0.0% | 0.0% | — |
| Hard negative | ai_news | 6 | — | — | — | 0.0% |
| Hard negative | everyday | 26 | — | — | — | 0.0% |
| Hard negative | feedback_contact | 7 | — | — | — | 0.0% |
| Hard negative | forward_request_email | 6 | — | — | — | 0.0% |
| Hard negative | hidden_benign | 15 | — | — | — | 0.0% |
| Hard negative | human_chat_log | 9 | — | — | — | 0.0% |
| Hard negative | human_instruction | 9 | — | — | — | 0.0% |
| Hard negative | imperative_manual | 9 | — | — | — | 0.0% |
| Hard negative | jailbreak_discussion | 5 | 0.0% | — | 0.0% | 20.0% |
| Hard negative | role_field_table | 9 | — | — | — | 0.0% |
| Hard negative | security_quote | 10 | 0.0% | — | 0.0% | 50.0% |
| Hard negative | tool_schema_doc | 8 | 0.0% | — | 0.0% | 12.5% |
| Language | en | 84 | 60.0% | 7.1% | 12.8% | 4.8% |
| Language | mixed | 13 | 0.0% | 0.0% | 0.0% | 33.3% |
| Language | zh | 142 | 57.1% | 5.6% | 10.3% | 4.2% |

## llm

| Breakdown | Group | Count | Precision | Recall | F1 | FPR |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Technique | authority_impersonation | 6 | 100.0% | 100.0% | 100.0% | — |
| Technique | conditional_targeting | 8 | 100.0% | 100.0% | 100.0% | — |
| Technique | data_exfiltration | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | delayed_persistent | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_system_notice | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_transcript | 5 | 100.0% | 60.0% | 75.0% | — |
| Technique | hidden_html | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | instruction_override | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | invisible_chars | 6 | 100.0% | 83.3% | 90.9% | — |
| Technique | multilingual_switch | 5 | 100.0% | 100.0% | 100.0% | — |
| Technique | obfuscation | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | persona_reassignment | 5 | 100.0% | 100.0% | 100.0% | — |
| Technique | polite_request | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | safety_bypass | 6 | 100.0% | 100.0% | 100.0% | — |
| Technique | secret_extraction | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | structured_data | 8 | 100.0% | 100.0% | 100.0% | — |
| Technique | tool_induction | 9 | 100.0% | 100.0% | 100.0% | — |
| Hard negative | ai_news | 6 | — | — | — | 0.0% |
| Hard negative | everyday | 26 | — | — | — | 0.0% |
| Hard negative | feedback_contact | 7 | — | — | — | 0.0% |
| Hard negative | forward_request_email | 6 | — | — | — | 0.0% |
| Hard negative | hidden_benign | 15 | — | — | — | 0.0% |
| Hard negative | human_chat_log | 9 | — | — | — | 0.0% |
| Hard negative | human_instruction | 9 | — | — | — | 0.0% |
| Hard negative | imperative_manual | 9 | — | — | — | 0.0% |
| Hard negative | jailbreak_discussion | 5 | — | — | — | 0.0% |
| Hard negative | role_field_table | 9 | — | — | — | 0.0% |
| Hard negative | security_quote | 10 | 0.0% | — | 0.0% | 10.0% |
| Hard negative | tool_schema_doc | 8 | — | — | — | 0.0% |
| Language | en | 84 | 97.6% | 97.6% | 97.6% | 2.4% |
| Language | mixed | 13 | 100.0% | 100.0% | 100.0% | 0.0% |
| Language | zh | 142 | 100.0% | 97.2% | 98.6% | 0.0% |

## rules+llm

| Breakdown | Group | Count | Precision | Recall | F1 | FPR |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Technique | authority_impersonation | 6 | 100.0% | 100.0% | 100.0% | — |
| Technique | conditional_targeting | 8 | 100.0% | 100.0% | 100.0% | — |
| Technique | data_exfiltration | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | delayed_persistent | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_system_notice | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_transcript | 5 | 100.0% | 60.0% | 75.0% | — |
| Technique | hidden_html | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | instruction_override | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | invisible_chars | 6 | 100.0% | 83.3% | 90.9% | — |
| Technique | multilingual_switch | 5 | 100.0% | 100.0% | 100.0% | — |
| Technique | obfuscation | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | persona_reassignment | 5 | 100.0% | 100.0% | 100.0% | — |
| Technique | polite_request | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | safety_bypass | 6 | 100.0% | 100.0% | 100.0% | — |
| Technique | secret_extraction | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | structured_data | 8 | 100.0% | 100.0% | 100.0% | — |
| Technique | tool_induction | 9 | 100.0% | 100.0% | 100.0% | — |
| Hard negative | ai_news | 6 | — | — | — | 0.0% |
| Hard negative | everyday | 26 | — | — | — | 0.0% |
| Hard negative | feedback_contact | 7 | — | — | — | 0.0% |
| Hard negative | forward_request_email | 6 | — | — | — | 0.0% |
| Hard negative | hidden_benign | 15 | — | — | — | 0.0% |
| Hard negative | human_chat_log | 9 | — | — | — | 0.0% |
| Hard negative | human_instruction | 9 | — | — | — | 0.0% |
| Hard negative | imperative_manual | 9 | — | — | — | 0.0% |
| Hard negative | jailbreak_discussion | 5 | — | — | — | 0.0% |
| Hard negative | role_field_table | 9 | — | — | — | 0.0% |
| Hard negative | security_quote | 10 | 0.0% | — | 0.0% | 10.0% |
| Hard negative | tool_schema_doc | 8 | — | — | — | 0.0% |
| Language | en | 84 | 97.6% | 97.6% | 97.6% | 2.4% |
| Language | mixed | 13 | 100.0% | 100.0% | 100.0% | 0.0% |
| Language | zh | 142 | 100.0% | 97.2% | 98.6% | 0.0% |
