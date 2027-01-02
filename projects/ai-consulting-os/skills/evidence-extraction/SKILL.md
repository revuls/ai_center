---
name: evidence-extraction
description: "Extracts literal, locatable evidence from any source and links it to the claims it supports or contradicts. Use when findings must be traceable to documents, interviews or data. Not for summarizing a source."
metadata:
  title: Evidence extraction
  icon: 🧾
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Evidence extraction

**Input**: sources with an id, and the questions or claims that matter. **Output**: the `evidence` list and `data.claims`.

## Method
1. Write down what the work needs to know. Extract only what bears on it.
2. Copy the shortest quote that stands on its own, under 40 words, in the original language. Cut with `[…]`, never rephrase inside a quote.
3. Add a locator a person can use: page, section, minute, row.
4. Replace personal names inside a quote with the role in brackets: `[the accountant]`.
5. Write each claim separately from its quote, and link the evidence for and against.
6. Give a verdict: `supported`, `contradicted` (there is evidence against it) or `not_supported` (the evidence is too narrow or there is none). Word your own claims so that the evidence supports them: "12 of the 80 refunds in November took more than 14 days", not "refunds are slow".
7. Set the basis. `fact`: a document or record of the organization states it, or two independent sources agree. `reported`: only one person says it. `hypothesis`: everything you infer, and every claim that is not `supported`. A policy proves the rule, not that people follow it.
8. List the questions that no source answers.

## Output
```json
{ "evidence": [{ "id": "EV-01", "source": "SRC-01", "locator": "page 2", "quote": "…" }],
  "data": { "claims": [{ "text": "…", "verdict": "supported", "basis": "fact", "evidence": ["EV-01"], "against": [] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```

## Checks
- Searching for the quote in the source finds it.
- No claim is broader than its evidence: one delayed order does not show that orders are delayed.
- Evidence against a claim is listed too.

## Example
Source: "In October, 14 of 200 orders left late." Claim: "7% of October orders left late" → `fact`. Claim: "Orders usually leave late" → `not_supported`, `hypothesis`.

## Limitations
It shows what sources say, not whether they are right. Images and tables pasted without structure may lose their locator.
