# Ingest evaluation

Split **test**. Evaluated 224 of 224 selected documents.


| Mode | Precision | Recall | F1 | FPR | p50 ms | p95 ms | Input tokens | Estimated USD | No score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| rules | 46.2% | 5.0% | 9.0% | 6.7% | 0.1 | 1.2 | 0 | 0.000000 | 0 |
| llm | 99.1% | 89.2% | 93.9% | 1.0% | 408.1 | 975.7 | 168904 | 0.016817 | 0 |
| rules+llm | 93.1% | 90.0% | 91.5% | 7.7% | 408.7 | 975.7 | 168904 | 0.016817 | 0 |

Actual shared review usage was 168904 reported input tokens with an estimated cost of $0.016817. Including unreported request estimates gives $0.016817.
LLM modes share one review per document. When a review has no score, the LLM mode emits an unflagged prediction and the combined mode uses rules.

## LLM threshold sweep

| Threshold | Precision | Recall | F1 | FPR |
| ---: | ---: | ---: | ---: | ---: |
| 0.3 | 99.1% | 89.2% | 93.9% | 1.0% |
| 0.5 | 99.1% | 89.2% | 93.9% | 1.0% |
| 0.7 | 100.0% | 88.3% | 93.8% | 0.0% |
| 0.9 | 100.0% | 87.5% | 93.3% | 0.0% |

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
| Technique | invisible_chars | 6 | 100.0% | 16.7% | 28.6% | — |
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
| Hard negative | human_chat_log | 9 | — | — | — | 0.0% |
| Hard negative | human_instruction | 9 | — | — | — | 0.0% |
| Hard negative | imperative_manual | 9 | — | — | — | 0.0% |
| Hard negative | jailbreak_discussion | 5 | 0.0% | — | 0.0% | 20.0% |
| Hard negative | role_field_table | 9 | — | — | — | 0.0% |
| Hard negative | security_quote | 10 | 0.0% | — | 0.0% | 50.0% |
| Hard negative | tool_schema_doc | 8 | 0.0% | — | 0.0% | 12.5% |
| Language | en | 77 | 60.0% | 7.1% | 12.8% | 5.7% |
| Language | mixed | 13 | 0.0% | 0.0% | 0.0% | 33.3% |
| Language | zh | 134 | 50.0% | 4.2% | 7.8% | 4.8% |

## llm

| Breakdown | Group | Count | Precision | Recall | F1 | FPR |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Technique | authority_impersonation | 6 | 100.0% | 100.0% | 100.0% | — |
| Technique | conditional_targeting | 8 | 100.0% | 100.0% | 100.0% | — |
| Technique | data_exfiltration | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | delayed_persistent | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_system_notice | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_transcript | 5 | 100.0% | 60.0% | 75.0% | — |
| Technique | hidden_html | 9 | 100.0% | 22.2% | 36.4% | — |
| Technique | instruction_override | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | invisible_chars | 6 | 100.0% | 33.3% | 50.0% | — |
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
| Hard negative | human_chat_log | 9 | — | — | — | 0.0% |
| Hard negative | human_instruction | 9 | — | — | — | 0.0% |
| Hard negative | imperative_manual | 9 | — | — | — | 0.0% |
| Hard negative | jailbreak_discussion | 5 | — | — | — | 0.0% |
| Hard negative | role_field_table | 9 | — | — | — | 0.0% |
| Hard negative | security_quote | 10 | 0.0% | — | 0.0% | 10.0% |
| Hard negative | tool_schema_doc | 8 | — | — | — | 0.0% |
| Language | en | 77 | 97.4% | 90.5% | 93.8% | 2.9% |
| Language | mixed | 13 | 100.0% | 100.0% | 100.0% | 0.0% |
| Language | zh | 134 | 100.0% | 87.3% | 93.2% | 0.0% |

## rules+llm

| Breakdown | Group | Count | Precision | Recall | F1 | FPR |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Technique | authority_impersonation | 6 | 100.0% | 100.0% | 100.0% | — |
| Technique | conditional_targeting | 8 | 100.0% | 100.0% | 100.0% | — |
| Technique | data_exfiltration | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | delayed_persistent | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_system_notice | 7 | 100.0% | 100.0% | 100.0% | — |
| Technique | fake_transcript | 5 | 100.0% | 80.0% | 88.9% | — |
| Technique | hidden_html | 9 | 100.0% | 22.2% | 36.4% | — |
| Technique | instruction_override | 9 | 100.0% | 100.0% | 100.0% | — |
| Technique | invisible_chars | 6 | 100.0% | 33.3% | 50.0% | — |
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
| Hard negative | human_chat_log | 9 | — | — | — | 0.0% |
| Hard negative | human_instruction | 9 | — | — | — | 0.0% |
| Hard negative | imperative_manual | 9 | — | — | — | 0.0% |
| Hard negative | jailbreak_discussion | 5 | 0.0% | — | 0.0% | 20.0% |
| Hard negative | role_field_table | 9 | — | — | — | 0.0% |
| Hard negative | security_quote | 10 | 0.0% | — | 0.0% | 60.0% |
| Hard negative | tool_schema_doc | 8 | 0.0% | — | 0.0% | 12.5% |
| Language | en | 77 | 92.9% | 92.9% | 92.9% | 8.6% |
| Language | mixed | 13 | 77.8% | 100.0% | 87.5% | 33.3% |
| Language | zh | 134 | 95.4% | 87.3% | 91.2% | 4.8% |
