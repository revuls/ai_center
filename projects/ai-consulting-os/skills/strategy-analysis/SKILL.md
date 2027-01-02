---
name: strategy-analysis
description: "Identifies an organization's stated strategic priorities, checks them against where its effort goes, and shows the tensions between them. Use when transformation work must align with strategy. Not for proposing a new strategy."
metadata:
  title: Strategy analysis
  icon: 🧭
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Strategy analysis

**Input**: evidence on plans, budgets, messages from leadership and business context. **Output**: `data.strategy`.

## Method
1. Collect what leadership says it wants. Keep who said it and when.
2. Look for what the organization does with money, people and time. Classify each priority: `backed` (stated, with resources), `stated_only`, or `practised_only` (resources without a statement).
3. Merge duplicates. Three to five priorities are usually enough; do not fill up to a number.
4. Name tensions: two priorities that compete for the same resource or need opposite decisions.
5. Say what each priority means for choosing transformation work.

## Output
```json
{ "data": { "strategy": {
  "horizon": null,
  "priorities": [{ "id": "STR-01", "text": "…", "support": "stated_only", "implication": "…", "basis": "fact", "evidence": ["EV-02"] }],
  "tensions": [{ "between": ["STR-01", "STR-02"], "text": "…", "decision_needed_from": "role" }] } } }
```
Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- The priority is the client's, not good advice for any company.
- `stated_only` is not written as a criticism: it may only mean that no budget was shared.
- Tensions are put as a decision for somebody, without taking it.

## Example
"Grow 20% in exports" and "no new hires in 2027" → tension: growth needs capacity that the freeze prevents, unless work is freed elsewhere. Decision: management committee.

## Limitations
Without budgets or plans, `support` cannot go beyond `stated_only`.
