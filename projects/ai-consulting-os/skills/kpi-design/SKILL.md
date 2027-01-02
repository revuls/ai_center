---
name: kpi-design
description: "Defines the few KPIs that will show whether an initiative works, with formula, baseline, target, guardrails and who measures. Use before a pilot or a change starts, when somebody must agree how the result will be judged. Not for recording the objectives of the business or calculating results."
metadata:
  title: KPI design
  icon: 🎯
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# KPI design

**Input**: one initiative with its plan, design and objectives, and the measurements that already exist. **Output**: `data.kpis` and `missing`.

## Method
1. Start from the problem that the initiative wants to solve and the decision at the end of the pilot. A KPI that would not change that decision is left out.
2. Between two and five KPIs per initiative, each with its `kind`: `result` (what had to improve), `process` (whether the new way is used) or `guardrail` (what must not get worse, such as errors, waits or complaints). At least one `result` and one `guardrail`.
3. `formula`: what is counted, divided by what, in which period. Two people must get the same number.
4. `better`: `lower` or `higher`.
5. `baseline`: `value` (a number, a range `{ "min": 2, "max": 3 }` or `null`) with its `period`. Only if a source gives it with the same formula. If not, `null`, and `how` says how to measure it before the change, in which step of the plan.
6. `target`: `value` with its `status`: `agreed` only if a source shows that the client accepted it; `proposed` if you suggest it, with the reason; `none` with `value: null` if there is no basis for one. In a guardrail, it is the limit that must not be passed.
7. Say where the data comes from, which `role` measures and how often. Prefer data that a system already records.
8. Measure the work, never a person. If a KPI would show the performance of somebody in particular, group it or change it.

## Output
```json
{ "data": { "kpis": [
  { "id": "KPI-01", "name": "Minutes to check an invoice", "parent": "INI-01", "objective": "OBJ-01", "kind": "result", "formula": "Minutes to find the order and compare, per invoice, in a timed sample", "unit": "minutes", "better": "lower",
    "baseline": { "value": { "min": 2, "max": 3 }, "period": "November 2026", "how": null }, "target": { "value": null, "status": "none", "reason": "…" },
    "data_source": "…", "role": "Accountant", "frequency": "…", "step": 2, "basis": "fact", "evidence": ["EV-404"] },
  { "id": "KPI-02", "name": "Wrong matches", "parent": "INI-01", "objective": null, "kind": "guardrail", "formula": "…", "unit": "%", "better": "lower",
    "baseline": { "value": null, "period": null, "how": "Check 30 invoices by hand in step 2" }, "target": { "value": 1, "status": "proposed", "reason": "…" },
    "data_source": "…", "role": "…", "frequency": "…", "step": 2, "basis": "hypothesis", "evidence": [] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`basis` and `evidence` describe the baseline: `fact` or `reported` when it has a value, `hypothesis` when it is `null`.

## Checks
- Every KPI without a baseline says how and when to measure it before the change.
- No target is `agreed` without evidence.
- No KPI of saved money or fewer people.

## Example
"The form should end incomplete requests" → `result`: incomplete requests ÷ requests, per month; baseline `null`, count last month's emails. `process`: requests by form ÷ all requests. `guardrail`: days from request to order, which must not go up.

## Limitations
A KPI shows that something changed, not why. Small samples move by chance.
