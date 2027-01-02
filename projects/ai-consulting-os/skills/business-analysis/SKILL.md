---
name: business-analysis
description: "Describes how an organization creates value, its constraints and its observed problems, from evidence. Use when an engagement starts or a recommendation needs its business context. Not for strategy, objectives or process detail."
metadata:
  title: Business analysis
  icon: 🏢
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Business analysis

**Input**: evidence with ids and the client's request. **Output**: `data.business` and `data.problems`.

## Method
1. Describe the business in the client's own terms: what it offers, to whom, how it earns money, what it depends on.
2. Record the constraints that limit any change: regulation, contracts, systems, dates, budget.
3. Look for problems. Write each one as *what happens → effect on a result*.
4. Turn a request for a tool into the problem behind it: "we want a chatbot" is not a problem. If no source shows the problem, write a gap.
5. Keep what is particular to this client. Remove any sentence that would be true of every company.

## Output
```json
{ "data": {
  "business": { "offer": [], "customers": [], "income": [], "depends_on": [], "constraints": [] },
  "problems": [{ "id": "PRB-01", "text": "what happens → effect", "affects": "…", "basis": "fact", "evidence": ["EV-03"] }],
  "departments_in_scope": [{ "name": "Finance", "basis": "fact", "evidence": ["EV-01"] }] } }
```
The lists in `business` hold objects with `text`, `basis` and `evidence`. Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- No problem is a missing tool or a solution in disguise.
- Causes are hypotheses unless a source demonstrates them.
- No sector figures from memory.

## Example
"Finance asks for OCR" → Problem: "Invoices are typed in by hand → the month closes eight days late" if both are in the evidence. If the delay is not, the effect is a gap.

## Limitations
It depends on the sources: it does not replace a market study or due diligence.
