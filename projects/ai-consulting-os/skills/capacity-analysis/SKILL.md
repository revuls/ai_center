---
name: capacity-analysis
description: "Compares the hours a process needs with the hours a role has available, without assessing individuals. Use when deciding if a team can absorb its workload or a growth in volume. Not for staff cuts or shift planning."
metadata:
  title: Capacity analysis
  icon: 👥
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Capacity analysis

**Input**: `data.time`, roles with headcount, and evidence about working hours. **Output**: `data.capacity` and `missing`.

## Method
1. Work by role, never by person. If a source compares people, use only the total of the role and leave the comparison out, also from notes and questions: do not even say that they differ. With a role of one person, describe the role and its dependence, not how that person works.
2. Hours needed: add the `hours_per_period` of the tasks of the role. List in `tasks` the ones included and in `not_counted` the ones without a figure.
3. Hours available: headcount × hours per person for this work, only if a source gives both. Contract hours are not hours available for this process: if only those are known, say so in `note`.
4. `load_percent` = needed ÷ available × 100, without decimals: the minimum is min needed ÷ max available; the maximum, max needed ÷ min available. If either is missing, `null`.
5. If a source announces a change in volume, recalculate the hours needed in `scenarios`, and say that the rest is assumed equal.
6. Ask for what is missing: what else the role does, and the peaks in the month.

## Output
```json
{ "data": { "capacity": [
  { "role": "Accountant", "people": 2, "period": "month", "tasks": ["TSK-02"], "not_counted": ["TSK-03"],
    "hours_needed": { "min": 20, "max": 30 }, "hours_available": { "min": 100, "max": 100 }, "load_percent": { "min": 20, "max": 30 },
    "scenarios": [{ "change": "volume +20%", "hours_needed": { "min": 24, "max": 36 } }], "note": null, "basis": "fact", "evidence": ["EV-401"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`. A calculation takes the weakest basis of its inputs.

## Checks
- Needed and available hours cover the same period.
- With tasks in `not_counted`, the result is a minimum and the text says so.
- No sentence suggests removing or judging people.

## Example
Two people with 50 hours a month each for invoices, and 20 to 30 hours needed → load of 20 to 30%. If half of the tasks have no figure, that load is only a minimum.

## Limitations
An average month hides the peaks. Most roles do more than the process under study.
