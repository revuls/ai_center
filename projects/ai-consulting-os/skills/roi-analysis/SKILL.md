---
name: roi-analysis
description: "Compares measured results with the baseline and calculates benefits, costs, return and total cost of ownership with the figures given. Use when a pilot or a change has data and somebody asks what it has been worth. Not for forecasting savings before a pilot or choosing KPIs."
metadata:
  title: ROI analysis
  icon: 💶
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# ROI analysis

**Input**: the agreed KPIs with their baseline and target, the measurements after the change, and the costs the client gives. **Output**: `data.measured`, `data.value` and `missing`.

## Method for the change
1. One entry in `measured` for each KPI that has a figure after the change. `before` and `after` are a number, a range `{ "min", "max" }` or `null`, as the source gives them. A KPI without one goes to `missing`.
2. `comparable`: `yes` only if formula, unit and kind of cases are the same; `no` if they are not. Doing the work in the new way is the change you measure, not a reason for `no`: what must be the same is where the count starts and ends, the unit and the kind of cases. A different way of summarizing (a range and an average) is a doubt for `other_causes`; `unknown` only if something in the sources makes you doubt it; write that doubt in `other_causes`. Two figures of the same KPI, from the same record and with the same unit, are comparable even if the number of cases is missing: ask for it. A period with a different volume or season is a cause to list in `other_causes`, not always a reason to say `no`.
3. `change` = after − before, and `change_percent` = change ÷ before × 100, with one decimal. Both `null` if one of them is a range, is `null`, or `comparable` is not `yes`.
4. `result`: `not_comparable` if `comparable` is not `yes` or a figure is missing; if not, `improved` or `worse` according to `better`; `no_clear_change` if they are equal or the ranges overlap.
5. `target_met`: `yes` or `no`, with the worst end of a range; `no_target` if the KPI has none. It does not depend on `comparable`: a limit that has been passed is `no` even when before and after cannot be compared.
6. Write in `other_causes` what else changed in the period. Say how many cases there are.

## Method for the value
7. One entry in `value` per initiative. In `benefits`, each with its `kind`:
   - `cash`: money that stops going out or comes in, and a source says so (overtime no longer paid, a cancelled licence).
   - `capacity`: freed hours. It stays in hours. It only becomes `cash` if the client has decided how that time turns into money.
   - `quality`: fewer errors, waits or complaints, in their unit.
8. `amount_year`: only for `cash`, with its `formula`. Extrapolating a pilot to a year or to everybody needs a source that says it will be extended; if not, ask.
9. `costs`: `once` or `yearly`, with its source. Include the time of the client's people only if a source values it. Ask for the usual ones that are missing: licences, maintenance, training, support.
10. `totals`, only if there is at least one `cash` benefit and the client confirms that the costs are complete (`costs_complete: "yes"`). If not, `status: "not_calculable"`, all `null`, and `why_not`:
    - `benefit_year`, `cost_once`, `cost_year`: sums.
    - `net_first_year` = benefit_year − cost_year − cost_once.
    - `roi_percent` = net_first_year ÷ (cost_once + cost_year) × 100.
    - `payback_months` = cost_once ÷ ((benefit_year − cost_year) ÷ 12); `null` if the benefit does not cover the yearly cost.
    - `tco_3_years` = cost_once + 3 × cost_year.
11. With a range, use the lower benefit and the higher cost, and say so.

## Output
```json
{ "data": { "measured": [
  { "id": "MV-01", "name": "Incomplete requests", "parent": "KPI-01", "better": "lower", "unit": "%", "before": 30, "after": 12, "cases": "50 requests", "comparable": "yes", "change": -18, "change_percent": -60, "result": "improved", "target": 10, "target_met": "no", "other_causes": ["…"], "basis": "fact", "evidence": ["EV-901"] }],
  "value": [{ "initiative": "INI-01",
    "benefits": [{ "what": "…", "kind": "capacity", "quantity": 12, "unit": "hours a month", "amount_year": null, "formula": "…", "basis": "hypothesis", "evidence": ["EV-901"] }],
    "costs": [{ "what": "Form licence", "when": "yearly", "amount": 240, "basis": "fact", "evidence": ["EV-902"] }], "costs_complete": "unknown",
    "totals": { "status": "not_calculable", "why_not": "…", "benefit_year": null, "cost_once": null, "cost_year": null, "net_first_year": null, "roi_percent": null, "payback_months": null, "tco_3_years": null } }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`status` is `calculated` or `not_calculable`. Use the currency of the client in the texts.

## Checks
- Repeat each subtraction, division and sum.
- Every result that got worse and every limit not met is in `summary`, in those words, before the good results.
- No freed hour is counted as money without a source.

## Example
Overtime paid before: 800 a month; after: 500. Tool: 1,000 once and 600 a year, and the client confirms that there are no more costs. Cash benefit 300 × 12 = 3,600; net first year 3,600 − 600 − 1,000 = 2,000; ROI 2,000 ÷ 1,600 = 125%; payback 1,000 ÷ (3,000 ÷ 12) = 4 months; TCO 1,000 + 1,800 = 2,800.

## Limitations
It calculates with the figures it receives. A change after a pilot may have other causes, and a short pilot says little about a whole year. It is not accounting or investment advice.
